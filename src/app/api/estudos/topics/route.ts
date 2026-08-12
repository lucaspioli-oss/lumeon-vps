import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeTopic } from "@/server/estudos/serialize";
import { requireActivePlan } from "@/lib/require-plan";

// POST — cria um tópico dentro de uma matéria
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const { subjectId, name } = body;

    if (!subjectId || typeof subjectId !== "string") {
      return NextResponse.json({ error: "subjectId é obrigatório" }, { status: 400 });
    }
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json({ error: "Nome do tópico é obrigatório" }, { status: 400 });
    }

    // Confirma que a matéria pertence a um plano do usuário
    const subject = await prisma.studySubject.findFirst({
      where: { id: subjectId, plan: { userId } },
      select: { id: true },
    });
    if (!subject) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }

    const last = await prisma.studyTopic.findFirst({
      where: { subjectId },
      orderBy: { position: "desc" },
      select: { position: true },
    });

    const topic = await prisma.studyTopic.create({
      data: {
        subjectId,
        name: name.trim(),
        position: (last?.position ?? -1) + 1,
      },
    });

    return NextResponse.json({ topic: serializeTopic(topic) });
  } catch (error) {
    console.error("[Estudos] Erro ao criar tópico:", error);
    return NextResponse.json({ error: "Falha ao criar tópico" }, { status: 500 });
  }
}
