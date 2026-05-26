import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { sendCommunityLaunchEmail } from "@/lib/email-community";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // 5min — broadcast pode demorar

const RATE_DELAY_MS = 120; // ~8/seg, dentro do limite Resend (100/seg) c/ folga

async function requireAdmin() {
  const session = await auth();
  const user = session?.user?.id
    ? await prisma.user.findUnique({
        where: { id: session.user.id },
        select: { id: true, email: true },
      })
    : null;
  if (!isAdmin(user?.email)) return null;
  return user;
}

/**
 * GET /api/admin/emails/community-launch
 * Mostra preview: quantos usuários receberiam, sample de emails.
 */
export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const totalUsers = await prisma.user.count({
      where: {
        email: { contains: "@" },
      },
    });
    const sample = await prisma.user.findMany({
      where: { email: { contains: "@" } },
      take: 5,
      orderBy: { createdAt: "desc" },
      select: { email: true, name: true },
    });
    return NextResponse.json({
      totalRecipients: totalUsers,
      sample,
      estimatedDurationMinutes: Math.ceil((totalUsers * RATE_DELAY_MS) / 60000),
    });
  } catch (error) {
    console.error("[community-launch GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

/**
 * POST /api/admin/emails/community-launch
 * Dispara broadcast a todos usuários.
 *
 * Body: { confirm: true, dryRun?: boolean, onlyEmail?: string (test) }
 */
export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await request.json();
    if (!body.confirm) {
      return NextResponse.json(
        { error: "Confirme com { confirm: true }" },
        { status: 400 },
      );
    }
    const dryRun = !!body.dryRun;
    const onlyEmail = body.onlyEmail ? String(body.onlyEmail).toLowerCase() : null;

    const users = onlyEmail
      ? await prisma.user.findMany({
          where: { email: onlyEmail },
          select: { email: true, name: true },
        })
      : await prisma.user.findMany({
          where: { email: { contains: "@" } },
          select: { email: true, name: true },
        });

    if (users.length === 0) {
      return NextResponse.json({ error: "Nenhum usuário" }, { status: 400 });
    }

    if (dryRun) {
      return NextResponse.json({
        ok: true,
        dryRun: true,
        wouldSendTo: users.length,
        sample: users.slice(0, 5).map((u) => u.email),
      });
    }

    let sent = 0;
    let failed = 0;
    const errors: Array<{ email: string; error: string }> = [];

    for (const user of users) {
      try {
        await sendCommunityLaunchEmail(user.email, user.name);
        sent++;
      } catch (err: unknown) {
        failed++;
        const msg = err instanceof Error ? err.message : String(err);
        errors.push({ email: user.email, error: msg });
      }
      if (RATE_DELAY_MS > 0) {
        await new Promise((r) => setTimeout(r, RATE_DELAY_MS));
      }
    }

    return NextResponse.json({
      ok: true,
      totalRecipients: users.length,
      sent,
      failed,
      errors: errors.slice(0, 20),
    });
  } catch (error) {
    console.error("[community-launch POST]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
