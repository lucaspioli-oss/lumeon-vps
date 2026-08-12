import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { areFriends } from "@/lib/friendship";
import { touchLastSeen } from "@/lib/last-seen";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  // Heartbeat: atualiza lastSeenAt (debounced, não bloqueia)
  touchLastSeen(userId);

  const conversations = await prisma.conversation.findMany({
    where: {
      OR: [{ user1Id: userId }, { user2Id: userId }],
    },
    include: {
      user1: {
        select: { id: true, name: true, username: true, image: true, lastSeenAt: true, stats: { select: { level: true } } },
      },
      user2: {
        select: { id: true, name: true, username: true, image: true, lastSeenAt: true, stats: { select: { level: true } } },
      },
      messages: {
        take: 1,
        orderBy: { createdAt: "desc" },
        select: { id: true, content: true, type: true, senderId: true, createdAt: true },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  // Count unread for each conversation
  const results = await Promise.all(
    conversations.map(async (c) => {
      const friend = c.user1Id === userId ? c.user2 : c.user1;
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: c.id,
          senderId: { not: userId },
          readAt: null,
        },
      });

      return {
        id: c.id,
        friend: {
          id: friend.id,
          name: friend.name,
          username: friend.username,
          image: friend.image,
          level: friend.stats?.level ?? 1,
          lastSeenAt: friend.lastSeenAt,
        },
        lastMessage: c.messages[0] || null,
        unreadCount,
        updatedAt: c.updatedAt,
      };
    })
  );

  return NextResponse.json({ conversations: results });
}

export async function POST(req: Request) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const userId = session.user.id;

  let body: { friendId: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { friendId } = body;
  if (!friendId) {
    return NextResponse.json({ error: "friendId obrigatório" }, { status: 400 });
  }

  if (friendId === userId) {
    return NextResponse.json({ error: "Não é possível conversar consigo mesmo" }, { status: 400 });
  }

  // Validate friendship
  const friends = await areFriends(userId, friendId);
  if (!friends) {
    return NextResponse.json({ error: "Vocês não são amigos" }, { status: 403 });
  }

  // Ensure user1Id < user2Id for uniqueness
  const [user1Id, user2Id] = [userId, friendId].sort();

  // Find or create conversation
  let conversation = await prisma.conversation.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: { user1Id, user2Id },
    });
  }

  return NextResponse.json({ conversationId: conversation.id });
}
