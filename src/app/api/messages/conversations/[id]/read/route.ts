import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const planCheck = await requireActivePlan();
  if (planCheck.blocked) return planCheck.response;
  const session = planCheck.session;

  const userId = session.user.id;
  const { id: conversationId } = await params;

  // Validate participant
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
  });

  if (!conversation || (conversation.user1Id !== userId && conversation.user2Id !== userId)) {
    return NextResponse.json({ error: "Conversa não encontrada" }, { status: 404 });
  }

  // Mark all unread messages from the other user as read
  const result = await prisma.message.updateMany({
    where: {
      conversationId,
      senderId: { not: userId },
      readAt: null,
    },
    data: { readAt: new Date() },
  });

  return NextResponse.json({ count: result.count });
}
