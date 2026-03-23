import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const userSelect = {
  id: true,
  username: true,
  name: true,
  image: true,
  stats: { select: { level: true, title: true } },
} as const;

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const [sent, received] = await Promise.all([
    prisma.friendship.findMany({
      where: { requesterId: userId, status: "pending" },
      include: { addressee: { select: userSelect } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.friendship.findMany({
      where: { addresseeId: userId, status: "pending" },
      include: { requester: { select: userSelect } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return NextResponse.json({
    sent: sent.map((f) => ({
      friendshipId: f.id,
      id: f.addressee.id,
      username: f.addressee.username,
      name: f.addressee.name,
      image: f.addressee.image,
      level: f.addressee.stats?.level ?? 1,
      title: f.addressee.stats?.title ?? "Iniciante",
      createdAt: f.createdAt.toISOString(),
    })),
    received: received.map((f) => ({
      friendshipId: f.id,
      id: f.requester.id,
      username: f.requester.username,
      name: f.requester.name,
      image: f.requester.image,
      level: f.requester.stats?.level ?? 1,
      title: f.requester.stats?.title ?? "Iniciante",
      createdAt: f.createdAt.toISOString(),
    })),
  });
}
