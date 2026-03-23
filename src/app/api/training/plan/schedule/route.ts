import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import type { TrainingPlanJson } from "@/types/training";

const DAY_NAMES = [
  "Domingo",
  "Segunda",
  "Terça",
  "Quarta",
  "Quinta",
  "Sexta",
  "Sábado",
];

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const plan = await prisma.trainingPlan.findUnique({
    where: { userId: session.user.id },
  });

  if (!plan) {
    return NextResponse.json({
      schedule: null,
      todayLabel: null,
      guidelines: null,
      progressionTips: null,
    });
  }

  const planJson = plan.planJson as unknown as TrainingPlanJson;
  const schedule = planJson.weeklySchedule ?? [];
  const today = DAY_NAMES[new Date().getDay()];
  const todayEntry = schedule.find((d) => d.day === today);

  return NextResponse.json({
    schedule,
    todayLabel: todayEntry?.templateLabel ?? null,
    guidelines: planJson.guidelines ?? [],
    progressionTips: planJson.progressionTips ?? [],
  });
}
