import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { invalidateCacheEntries } from "@/lib/admin-revenue-cache";

export const dynamic = "force-dynamic";

async function checkAdmin() {
  const session = await auth();
  return session?.user?.email && isAdmin(session.user.email) ? session : null;
}

export async function POST(request: NextRequest) {
  if (!(await checkAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { date, platform, amountBrl, notes } = await request.json();
  if (!date || !amountBrl || amountBrl <= 0) {
    return NextResponse.json({ error: "date e amountBrl obrigatórios" }, { status: 400 });
  }

  const dateObj = new Date(date + "T12:00:00Z");

  const record = await prisma.adSpend.upsert({
    where: { date_platform: { date: dateObj, platform: platform || "facebook" } },
    create: { date: dateObj, platform: platform || "facebook", amountBrl: Number(amountBrl), notes: notes || null },
    update: { amountBrl: Number(amountBrl), notes: notes || null },
  });

  // Ad spend afeta cache de period (totals, daily) e global (cac.history all-time)
  await invalidateCacheEntries("period:*", "global");

  return NextResponse.json({ ok: true, record });
}

export async function DELETE(request: NextRequest) {
  if (!(await checkAdmin())) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await request.json();
  if (!id) return NextResponse.json({ error: "id obrigatório" }, { status: 400 });

  await prisma.adSpend.delete({ where: { id } });
  await invalidateCacheEntries("period:*", "global");
  return NextResponse.json({ ok: true });
}
