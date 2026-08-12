import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { areFriends } from "@/lib/friendship";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;
  const { id: conversationId } = await params;

  // Validate participant
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
    return NextResponse.json({ error: "Conversa não encontrada" }, { status: 404 });
  }

  const { searchParams } = new URL(req.url);
  const cursor = searchParams.get("cursor");
  const limit = Math.min(parseInt(searchParams.get("limit") || "30"), 50);

  const messages = await prisma.message.findMany({
    where: { conversationId },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: { createdAt: "desc" },
    include: {
      sender: {
        select: { id: true, name: true, image: true },
      },
      reactions: {
        select: { id: true, userId: true, emoji: true },
      },
    },
  });

  const hasMore = messages.length > limit;
  if (hasMore) messages.pop();

  const friendId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
  const friend = await prisma.user.findUnique({
    where: { id: friendId },
    select: { id: true, name: true, username: true, image: true, stats: { select: { level: true } } },
  });

  return NextResponse.json({
    messages,
    nextCursor: hasMore ? messages[messages.length - 1]?.id : null,
    friend,
  });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const userId = session.user.id;
  const { id: conversationId } = await params;

  // Validate participant
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
    return NextResponse.json({ error: "Conversa não encontrada" }, { status: 404 });
  }

  // Validate friendship still active
  const friendId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
  const friends = await areFriends(userId, friendId);
  if (!friends) {
    return NextResponse.json({ error: "Vocês não são mais amigos" }, { status: 403 });
  }

  let body: { type?: string; content?: string; imageUrl?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const type = body.type || "text";

  if (type === "text") {
    if (!body.content?.trim()) {
      return NextResponse.json({ error: "Mensagem vazia" }, { status: 400 });
    }
    if (body.content.length > 2000) {
      return NextResponse.json({ error: "Mensagem muito longa (max 2000 caracteres)" }, { status: 400 });
    }
  }

  if (type === "image") {
    if (!body.imageUrl) {
      return NextResponse.json({ error: "Imagem obrigatória" }, { status: 400 });
    }
    // ~300KB base64 limit
    if (body.imageUrl.length > 400000) {
      return NextResponse.json({ error: "Imagem muito grande (max ~300KB)" }, { status: 400 });
    }
  }

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId,
        senderId: userId,
        type: type as "text" | "image",
        content: body.content?.trim() || null,
        imageUrl: type === "image" ? body.imageUrl : null,
      },
      include: {
        sender: { select: { id: true, name: true, image: true } },
        reactions: { select: { id: true, userId: true, emoji: true } },
      },
    }),
    prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    }),
  ]);

  return NextResponse.json({ message }, { status: 201 });
}
