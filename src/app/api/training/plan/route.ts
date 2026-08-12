import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const plan = await prisma.trainingPlan.findUnique({
    where: { userId: session.user.id },
  });

  return NextResponse.json({ plan });
}

export async function DELETE() {
  const result = await requireActivePlan();
  if (result.blocked) return result.response;
  const session = result.session;

  const userId = session.user.id;

  // Deactivate all AI-generated templates
  await prisma.workoutTemplate.updateMany({
    where: { userId, isAiGenerated: true },
    data: { isActive: false },
  });

  // Delete the plan
  await prisma.trainingPlan.deleteMany({
    where: { userId },
  });

  return NextResponse.json({ ok: true });
}
