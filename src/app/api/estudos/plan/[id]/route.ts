import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeStudyPlan } from "@/server/estudos/serialize";
import type { PlanStatus, WeekDay } from "@/types/estudos";
import { requireActivePlan } from "@/lib/require-plan";

const STATUSES: PlanStatus[] = ["active", "archived", "completed"];
const WEEK_DAYS: WeekDay[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// PATCH — edita campos do plano (título, meta, data-alvo, horas, dias, status...)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await params;

    const existing = await prisma.studyPlan.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
    }

    const body = await request.json();
    const data: Record<string, unknown> = {};

    if (typeof body.title === "string" && body.title.trim()) data.title = body.title.trim();
    if ("goal" in body) data.goal = typeof body.goal === "string" && body.goal.trim() ? body.goal.trim() : null;
    if ("targetDate" in body) data.targetDate = body.targetDate ? new Date(body.targetDate) : null;
    if ("weeklyHours" in body) data.weeklyHours = typeof body.weeklyHours === "number" && body.weeklyHours > 0 ? body.weeklyHours : null;
    if (Array.isArray(body.studyDays)) {
      const days = body.studyDays.filter((d: unknown): d is WeekDay => typeof d === "string" && WEEK_DAYS.includes(d as WeekDay));
      data.studyDays = JSON.stringify(days);
    }
    if (typeof body.status === "string" && STATUSES.includes(body.status)) data.status = body.status;

    const plan = await prisma.studyPlan.update({
      where: { id },
      data,
      include: {
        subjects: {
          orderBy: { position: "asc" },
          include: { topics: { orderBy: { position: "asc" } } },
        },
      },
    });

    return NextResponse.json({ plan: serializeStudyPlan(plan) });
  } catch (error) {
    console.error("[Estudos] Erro ao editar plano:", error);
    return NextResponse.json({ error: "Falha ao editar plano" }, { status: 500 });
  }
}

// DELETE — remove o plano (cascateia matérias, tópicos e sessões via SetNull/Cascade)
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await params;

    const existing = await prisma.studyPlan.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Plano não encontrado" }, { status: 404 });
    }

    await prisma.studyPlan.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Estudos] Erro ao remover plano:", error);
    return NextResponse.json({ error: "Falha ao remover plano" }, { status: 500 });
  }
}
