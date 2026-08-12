import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkBadges } from "@/lib/badges";
import { createNotification } from "@/lib/in-app-notifications";
import { requireActivePlan } from "@/lib/require-plan";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const { id } = await params;
  const userId = session.user.id;

  let body: { action: "accept" | "reject" };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Body inválido" }, { status: 400 });
  }

  const { action } = body;
  if (!["accept", "reject"].includes(action)) {
    return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
  }

  const friendship = await prisma.friendship.findUnique({
    where: { id },
  });

  if (!friendship) {
    return NextResponse.json({ error: "Solicitação não encontrada" }, { status: 404 });
  }

  // Only the addressee can accept/reject
  if (friendship.addresseeId !== userId) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  if (friendship.status !== "pending") {
    return NextResponse.json({ error: "Solicitação já processada" }, { status: 400 });
  }

  const updated = await prisma.friendship.update({
    where: { id },
    data: { status: action === "accept" ? "accepted" : "rejected" },
  });

  // Notify requester + check badges on accept
  if (action === "accept") {
    const accepter = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, username: true },
    });
    createNotification({
      userId: friendship.requesterId,
      actorId: userId,
      type: "friend_accepted",
      title: "Amizade aceita!",
      body: `${accepter?.name || "Alguém"} aceitou sua solicitação`,
      actionUrl: accepter?.username ? `/u/${accepter.username}` : "/social",
    }).catch(() => {});

    checkBadges(userId, "friendship").catch(() => {});
    checkBadges(friendship.requesterId, "friendship").catch(() => {});
  }

  return NextResponse.json({ friendship: updated });
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const { id } = await params;
  const userId = session.user.id;

  const friendship = await prisma.friendship.findUnique({
    where: { id },
  });

  if (!friendship) {
    return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
  }

  // Only participants can delete
  if (friendship.requesterId !== userId && friendship.addresseeId !== userId) {
    return NextResponse.json({ error: "Sem permissão" }, { status: 403 });
  }

  await prisma.friendship.delete({ where: { id } });

  return NextResponse.json({ success: true });
}
