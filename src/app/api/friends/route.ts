import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkBadges } from "@/lib/badges";
import { createNotification } from "@/lib/in-app-notifications";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  const friendships = await prisma.friendship.findMany({
    where: {
      status: "accepted",
      OR: [
        { requesterId: userId },
        { addresseeId: userId },
      ],
    },
    include: {
      requester: {
        select: { id: true, username: true, name: true, image: true, lastSeenAt: true, stats: { select: { level: true, title: true, globalStreak: true } } },
      },
      addressee: {
        select: { id: true, username: true, name: true, image: true, lastSeenAt: true, stats: { select: { level: true, title: true, globalStreak: true } } },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const friends = friendships.map((f) => {
    const friend = f.requesterId === userId ? f.addressee : f.requester;
    return {
      friendshipId: f.id,
      id: friend.id,
      username: friend.username,
      name: friend.name,
      image: friend.image,
      level: friend.stats?.level ?? 1,
      title: friend.stats?.title ?? "Iniciante",
      globalStreak: friend.stats?.globalStreak ?? 0,
      lastSeenAt: friend.lastSeenAt,
    };
  });

  return NextResponse.json({ friends });
}

export async function POST(req: Request) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const userId = session.user.id;

  let body: { username: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { username } = body;
  if (!username) {
    return NextResponse.json({ error: "Username obrigatório" }, { status: 400 });
  }

  // Find target user
  const target = await prisma.user.findUnique({
    where: { username: username.toLowerCase().trim() },
    select: { id: true },
  });

  if (!target) {
    return NextResponse.json({ error: "Usuário não encontrado" }, { status: 404 });
  }

  if (target.id === userId) {
    return NextResponse.json({ error: "Você não pode adicionar a si mesmo" }, { status: 400 });
  }

  // Check existing friendship
  const existing = await prisma.friendship.findFirst({
    where: {
      OR: [
        { requesterId: userId, addresseeId: target.id },
        { requesterId: target.id, addresseeId: userId },
      ],
    },
  });

  if (existing) {
    if (existing.status === "accepted") {
      return NextResponse.json({ error: "Vocês já são amigos" }, { status: 400 });
    }
    if (existing.status === "pending") {
      return NextResponse.json({ error: "Solicitação já enviada" }, { status: 400 });
    }
    // If rejected, allow new request by deleting old one
    if (existing.status === "rejected") {
      await prisma.friendship.delete({ where: { id: existing.id } });
    }
  }

  // Check pending limit
  const pendingCount = await prisma.friendship.count({
    where: { requesterId: userId, status: "pending" },
  });

  if (pendingCount >= 50) {
    return NextResponse.json({ error: "Limite de 50 solicitações pendentes atingido" }, { status: 400 });
  }

  const friendship = await prisma.friendship.create({
    data: {
      requesterId: userId,
      addresseeId: target.id,
      status: "pending",
    },
  });

  // Notify target about friend request
  const requester = await prisma.user.findUnique({
    where: { id: userId },
    select: { name: true },
  });
  createNotification({
    userId: target.id,
    actorId: userId,
    type: "friend_request",
    title: "Solicitação de amizade",
    body: `${requester?.name || "Alguém"} enviou uma solicitação de amizade`,
    actionUrl: "/social",
  }).catch(() => {});

  // Check badges non-blocking
  checkBadges(userId, "friendship").catch(() => {});

  return NextResponse.json({ friendship }, { status: 201 });
}
