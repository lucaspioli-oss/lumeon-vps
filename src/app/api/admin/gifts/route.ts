import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim());

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.email || !ADMIN_EMAILS.includes(session.user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, coins = 0, roomChoices = 0, charChoices = 0, message } = await request.json();

  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  const gift = await prisma.userGift.create({
    data: { userId, coins, roomChoices, charChoices, message: message || null },
  });

  return NextResponse.json({ ok: true, gift });
}

export async function GET() {
  const session = await auth();
  if (!session?.user?.email || !ADMIN_EMAILS.includes(session.user.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const gifts = await prisma.userGift.findMany({
    include: { user: { select: { name: true, email: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json(gifts);
}
