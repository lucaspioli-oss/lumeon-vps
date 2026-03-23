import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim()).filter(Boolean);

async function isAdmin() {
  const session = await auth();
  return session?.user?.email && ADMIN_EMAILS.includes(session.user.email);
}

export async function GET() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const errors = await prisma.clientError.findMany({
    orderBy: { createdAt: "desc" },
    take: 200,
  });

  const total = await prisma.clientError.count();

  // Group by message
  const map = new Map<string, { count: number; lastSeen: Date; sample: typeof errors[0] }>();
  for (const e of errors) {
    const key = e.message.slice(0, 100);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { count: 1, lastSeen: e.createdAt, sample: e });
    } else {
      existing.count++;
      if (e.createdAt > existing.lastSeen) existing.lastSeen = e.createdAt;
    }
  }

  const grouped = Array.from(map.values())
    .sort((a, b) => b.count - a.count)
    .map((g) => ({
      count: g.count,
      lastSeen: g.lastSeen.toISOString(),
      sample: { ...g.sample, createdAt: g.sample.createdAt.toISOString() },
    }));

  return NextResponse.json({
    errors: errors.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })),
    grouped,
    total,
  });
}

export async function DELETE() {
  if (!(await isAdmin())) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.clientError.deleteMany();
  return NextResponse.json({ ok: true });
}
