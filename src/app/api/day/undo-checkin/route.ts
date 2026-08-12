import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getActiveDate } from "@/lib/server-date";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Usa dia lógico (active day)
    const date = await getActiveDate(session.user.id);

    const existing = await prisma.day.findFirst({
      where: { date, userId: session.user.id, status: "active" },
    });

    if (!existing) {
      return NextResponse.json(
        { error: "Nenhum check-in ativo encontrado" },
        { status: 404 }
      );
    }

    // Verifica se não tem completions no dia lógico (hábitos marcados)
    const completionsToday = await prisma.completion.count({
      where: { userId: session.user.id, date },
    });

    if (completionsToday > 0) {
      return NextResponse.json(
        { error: "Não é possível cancelar o check-in com hábitos concluídos. Desmarque os hábitos primeiro." },
        { status: 400 }
      );
    }

    const day = await prisma.day.update({
      where: { id: existing.id },
      data: {
        status: "pending",
        checkInAt: null,
      },
    });

    return NextResponse.json(day);
  } catch (error) {
    console.error("Error canceling check-in:", error);
    return NextResponse.json(
      { error: "Erro ao cancelar check-in" },
      { status: 500 }
    );
  }
}
