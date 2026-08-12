import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

const ALLOWED_EMOJIS = ["❤️", "😂", "👍", "🔥", "😮", "😢"];

export async function POST(req: Request) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const userId = session.user.id;

  let body: { messageId: string; emoji: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { messageId, emoji } = body;
  if (!messageId || !emoji) {
    return NextResponse.json({ error: "messageId e emoji obrigatórios" }, { status: 400 });
  }

  if (!ALLOWED_EMOJIS.includes(emoji)) {
    return NextResponse.json({ error: "Emoji não permitido" }, { status: 400 });
  }

  // Validate message exists and user is participant
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    include: { conversation: true },
  });

  if (!message) {
    return NextResponse.json({ error: "Mensagem não encontrada" }, { status: 404 });
  }

  const conv = message.conversation;
  if (conv.user1Id !== userId && conv.user2Id !== userId) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  // Toggle: if exists, remove; if not, create
  const existing = await prisma.messageReaction.findUnique({
    where: { messageId_userId_emoji: { messageId, userId, emoji } },
  });

  let action: "added" | "removed";
  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
    action = "removed";
  } else {
    await prisma.messageReaction.create({
      data: { messageId, userId, emoji },
    });
    action = "added";
  }

  // Return updated reactions
  const reactions = await prisma.messageReaction.findMany({
    where: { messageId },
    select: { id: true, userId: true, emoji: true },
  });

  return NextResponse.json({ action, reactions });
}
