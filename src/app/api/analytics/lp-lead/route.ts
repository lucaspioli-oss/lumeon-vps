import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const { email, sessionId, page, source, medium, campaign } = await request.json();

    if (!email || !email.includes("@")) {
      return NextResponse.json({ ok: false, error: "Email inválido" }, { status: 400 });
    }

    const normalized = email.toLowerCase().trim();

    // Upsert — if lead already exists for this session, update; else create
    const existing = await prisma.lpLead.findFirst({
      where: { email: normalized, sessionId: sessionId || undefined },
    });

    if (!existing) {
      await prisma.lpLead.create({
        data: {
          email: normalized,
          sessionId: sessionId ? String(sessionId).slice(0, 64) : null,
          page: String(page || "lp12").slice(0, 32),
          source: source ? String(source).slice(0, 64) : null,
          medium: medium ? String(medium).slice(0, 64) : null,
          campaign: campaign ? String(campaign).slice(0, 128) : null,
        },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[lp-lead] Error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
