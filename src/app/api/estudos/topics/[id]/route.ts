import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeTopic } from "@/server/estudos/serialize";
import type { TopicStatus } from "@/types/estudos";

const TOPIC_STATUSES: TopicStatus[] = ["todo", "studying", "done", "mastered"];

/** Confirma que o tópico pertence a um plano do usuário. */
async function ownsTopic(topicId: string, userId: string): Promise<boolean> {
  const topic = await prisma.studyTopic.findFirst({
    where: { id: topicId, subject: { plan: { userId } } },
    select: { id: true },
  });
  return !!topic;
}

// PATCH — edita nome/status/posição/notas do tópico
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    if (!(await ownsTopic(id, session.user.id))) {
      return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if (typeof body.status === "string" && TOPIC_STATUSES.includes(body.status)) data.status = body.status;
    if ("notes" in body) data.notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
    if (typeof body.position === "number") data.position = Math.round(body.position);

    const topic = await prisma.studyTopic.update({ where: { id }, data });
    return NextResponse.json({ topic: serializeTopic(topic) });
  } catch (error) {
    console.error("[Estudos] Erro ao editar tópico:", error);
    return NextResponse.json({ error: "Falha ao editar tópico" }, { status: 500 });
  }
}

// DELETE — remove o tópico
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    if (!(await ownsTopic(id, session.user.id))) {
      return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    await prisma.studyTopic.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Estudos] Erro ao remover tópico:", error);
    return NextResponse.json({ error: "Falha ao remover tópico" }, { status: 500 });
  }
}
