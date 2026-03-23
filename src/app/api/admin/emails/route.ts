import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

const RESEND_API_KEY = process.env.RESEND_API_KEY;

interface ResendReceivingEmail {
  id: string;
  from: string;
  to: string[];
  subject: string;
  created_at: string;
  message_id: string;
}

interface ResendEmailDetail {
  id: string;
  from: string;
  to: string[];
  subject: string;
  text: string | null;
  html: string | null;
  created_at: string;
  headers?: { from?: string };
}

/**
 * Syncs emails from Resend Receiving API into local InboundEmail table.
 * Only fetches details for emails not already in the DB.
 */
async function syncFromResend() {
  if (!RESEND_API_KEY) return;

  try {
    const listRes = await fetch("https://api.resend.com/emails/receiving", {
      headers: { Authorization: `Bearer ${RESEND_API_KEY}` },
      next: { revalidate: 0 },
    });
    if (!listRes.ok) return;

    const list = await listRes.json();
    const resendEmails: ResendReceivingEmail[] = list.data || [];
    if (resendEmails.length === 0) return;

    // Check which ones we already have (by resend ID stored as id)
    const resendIds = resendEmails.map((e) => e.id);
    const existing = await prisma.inboundEmail.findMany({
      where: { id: { in: resendIds } },
      select: { id: true },
    });
    const existingIds = new Set(existing.map((e) => e.id));

    const newEmails = resendEmails.filter((e) => !existingIds.has(e.id));
    if (newEmails.length === 0) return;

    // Fetch full details for new emails (parallel, max 5 concurrent)
    const details = await Promise.all(
      newEmails.map(async (email) => {
        try {
          const detailRes = await fetch(
            `https://api.resend.com/emails/receiving/${email.id}`,
            { headers: { Authorization: `Bearer ${RESEND_API_KEY}` } }
          );
          if (!detailRes.ok) return null;
          return (await detailRes.json()) as ResendEmailDetail;
        } catch {
          return null;
        }
      })
    );

    // Insert new emails into DB
    for (const detail of details) {
      if (!detail) continue;

      // Extract name from "Name <email>" format
      const fromRaw = detail.headers?.from || detail.from;
      let fromEmail = detail.from;
      let fromName: string | null = null;
      const nameMatch = fromRaw.match(/^"?(.+?)"?\s*<(.+)>$/);
      if (nameMatch) {
        fromName = nameMatch[1].trim();
        fromEmail = nameMatch[2].trim();
      }

      await prisma.inboundEmail.create({
        data: {
          id: detail.id, // Use Resend ID as our ID for dedup
          from: fromEmail,
          fromName,
          to: Array.isArray(detail.to) ? detail.to[0] : (detail.to || ""),
          subject: detail.subject || null,
          textBody: detail.text || null,
          htmlBody: detail.html || null,
          receivedAt: new Date(detail.created_at),
        },
      });
    }
  } catch (err) {
    console.error("[admin/emails] Resend sync error:", err);
  }
}

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  // Sync new emails from Resend before returning
  await syncFromResend();

  const { searchParams } = request.nextUrl;
  const unreadOnly = searchParams.get("unread") === "true";
  const page = parseInt(searchParams.get("page") || "1");
  const perPage = 30;

  const where = unreadOnly ? { read: false } : {};

  const [emails, total, unreadCount] = await Promise.all([
    prisma.inboundEmail.findMany({
      where,
      orderBy: { receivedAt: "desc" },
      skip: (page - 1) * perPage,
      take: perPage,
    }),
    prisma.inboundEmail.count({ where }),
    prisma.inboundEmail.count({ where: { read: false } }),
  ]);

  return NextResponse.json({ emails, total, unreadCount, page, perPage });
}
