import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { checkBadges } from "@/lib/badges";
import { requireActivePlan } from "@/lib/require-plan";

// GET — list user's active workout templates
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    const templates = await prisma.workoutTemplate.findMany({
      where: { userId, isActive: true },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { position: "asc" },
        },
        // Conta apenas sessões concluídas — abandonadas/ativas não entram no total exibido.
        _count: { select: { sessions: { where: { status: "completed" } } } },
        sessions: {
          where: { status: "completed" },
          orderBy: { finishedAt: "desc" },
          take: 1,
          select: { date: true, finishedAt: true },
        },
      },
      orderBy: { position: "asc" },
    });

    // Add lastSessionDate/lastSessionAt and remove raw sessions array.
    // lastSessionAt é o timestamp real de conclusão (evita o bug de fuso ao formatar
    // tempo relativo a partir de uma data YYYY-MM-DD interpretada como meia-noite UTC).
    const templatesWithLastSession = templates.map((t) => {
      const { sessions, ...rest } = t;
      return {
        ...rest,
        lastSessionDate: sessions[0]?.date ?? null,
        lastSessionAt: sessions[0]?.finishedAt ?? null,
      };
    });

    return NextResponse.json({ templates: templatesWithLastSession });
  } catch (error) {
    console.error("[Training] Error fetching templates:", error);
    return NextResponse.json({ error: "Failed to load templates" }, { status: 500 });
  }
}

// POST — create new workout template
export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const body = await request.json();
    const { name, label, description, color, exercises } = body;

    if (!name || typeof name !== "string" || name.trim().length === 0) {
      return NextResponse.json({ error: "Nome da ficha obrigatorio" }, { status: 400 });
    }

    if (!exercises || !Array.isArray(exercises) || exercises.length === 0) {
      return NextResponse.json({ error: "Adicione pelo menos um exercicio" }, { status: 400 });
    }

    // Get next position
    const lastTemplate = await prisma.workoutTemplate.findFirst({
      where: { userId, isActive: true },
      orderBy: { position: "desc" },
      select: { position: true },
    });
    const nextPosition = (lastTemplate?.position ?? -1) + 1;

    const template = await prisma.workoutTemplate.create({
      data: {
        userId,
        name: name.trim(),
        label: label?.trim() || null,
        description: description?.trim() || null,
        color: color || "#8B5CF6",
        position: nextPosition,
        exercises: {
          create: exercises.map((ex: {
            exerciseId: string;
            position: number;
            targetSets?: number;
            targetReps?: string;
            targetRestSec?: number;
            notes?: string;
            supersetGroup?: string;
          }) => ({
            exerciseId: ex.exerciseId,
            position: ex.position ?? 0,
            targetSets: ex.targetSets ?? 3,
            targetReps: String(ex.targetReps ?? "12"),
            targetRestSec: ex.targetRestSec ?? 60,
            notes: ex.notes || null,
            supersetGroup: ex.supersetGroup || null,
          })),
        },
      },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { position: "asc" },
        },
        _count: { select: { sessions: true } },
      },
    });

    // Check badges for first_template
    const newBadges = await checkBadges(userId, "training");

    return NextResponse.json({
      template,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Training] Error creating template:", error);
    return NextResponse.json({ error: "Failed to create template" }, { status: 500 });
  }
}
