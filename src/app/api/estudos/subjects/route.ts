import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeSubject } from "@/server/estudos/serialize";

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  if (typeof n !== "number" || Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

// POST — cria uma matéria dentro de um plano
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const body = await request.json();
    const { planId, name, color, weight, difficulty } = body;

    if (!planId || typeof planId !== "string") {
      return NextResponse.json({ error: "planId é obrigatório" }, { status: 400 });
    }
    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json({ error: "Nome da matéria é obrigatório" }, { status: 400 });
    }

    // Confirma que o plano pertence ao usuário
    const plan = await prisma.studyPlan.findFirst({
      where: { id: planId, userId },
      select: { id: true },
    });
    if (!plan) {
      return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
    }

    const last = await prisma.studySubject.findFirst({
      where: { planId },
      orderBy: { position: "desc" },
      select: { position: true },
    });

    const subject = await prisma.studySubject.create({
      data: {
        planId,
        name: name.trim(),
        color: typeof color === "string" && color.trim() ? color.trim() : null,
        weight: clamp(weight, 1, 5, 3),
        difficulty: clamp(difficulty, 1, 5, 3),
        position: (last?.position ?? -1) + 1,
      },
      include: { topics: { orderBy: { position: "asc" } } },
    });

    return NextResponse.json({ subject: serializeSubject(subject) });
  } catch (error) {
    console.error("[Estudos] Erro ao criar matéria:", error);
    return NextResponse.json({ error: "Falha ao criar matéria" }, { status: 500 });
  }
}
