import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

const WEEKS = 10;

// GET — dados agregados de progresso para o card e a aba de histórico:
// volume semanal (últimas 10 semanas ISO), recordes (PRs) por exercício e
// lista de exercícios treinados (para o gráfico de evolução de carga).
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;

    // Segunda-feira da semana atual (semana ISO, igual ao /stats)
    const now = new Date();
    const dow = now.getDay();
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    const currentMonday = new Date(now);
    currentMonday.setDate(now.getDate() + mondayOffset);
    currentMonday.setHours(0, 0, 0, 0);

    const firstMonday = new Date(currentMonday);
    firstMonday.setDate(currentMonday.getDate() - 7 * (WEEKS - 1));
    const firstMondayStr = firstMonday.toISOString().slice(0, 10);

    // Séries concluídas (com carga e reps) dentro da janela de 10 semanas
    const sets = await prisma.workoutSet.findMany({
      where: {
        session: { userId, status: "completed", date: { gte: firstMondayStr } },
        reps: { not: null },
        weightKg: { not: null },
        isWarmup: false,
      },
      select: { reps: true, weightKg: true, session: { select: { date: true } } },
    });

    // Bucketiza o volume (reps × kg) por índice de semana
    const buckets = new Array(WEEKS).fill(0);
    for (const s of sets) {
      const d = new Date(s.session.date + "T12:00:00");
      const diffDays = Math.floor((d.getTime() - firstMonday.getTime()) / 86400000);
      const wi = Math.floor(diffDays / 7);
      if (wi >= 0 && wi < WEEKS) {
        buckets[wi] += (s.reps ?? 0) * (s.weightKg ?? 0);
      }
    }
    const weeklyVolume = buckets.map((volume, i) => {
      const ws = new Date(firstMonday);
      ws.setDate(firstMonday.getDate() + 7 * i);
      return { weekStart: ws.toISOString().slice(0, 10), volume: Math.round(volume) };
    });
    const thisWeekVolume = Math.round(buckets[WEEKS - 1]);
    const lastWeekVolume = Math.round(buckets[WEEKS - 2] ?? 0);

    // Recordes (PR) por exercício — maior carga em série válida
    const grouped = await prisma.workoutSet.groupBy({
      by: ["exerciseName"],
      where: {
        session: { userId, status: "completed" },
        isWarmup: false,
        weightKg: { not: null },
      },
      _max: { weightKg: true },
    });
    const prs = grouped
      .filter((g) => g._max.weightKg != null)
      .map((g) => ({ exerciseName: g.exerciseName, maxWeightKg: g._max.weightKg! }))
      .sort((a, b) => b.maxWeightKg - a.maxWeightKg);

    // Exercícios distintos treinados (com id e carga) — para o seletor do gráfico
    const exRows = await prisma.workoutSet.findMany({
      where: {
        session: { userId, status: "completed" },
        exerciseId: { not: null },
        weightKg: { not: null },
        isWarmup: false,
      },
      select: { exerciseId: true, exerciseName: true },
      distinct: ["exerciseId"],
    });
    const exercises = exRows
      .filter((e) => e.exerciseId)
      .map((e) => ({ exerciseId: e.exerciseId!, exerciseName: e.exerciseName }))
      .sort((a, b) => a.exerciseName.localeCompare(b.exerciseName));

    // Exercício destaque do card: o mais treinado (mais séries válidas), com sua
    // progressão de carga (carga máx por sessão) — sinal direto de "tô progredindo?".
    const setCounts = await prisma.workoutSet.groupBy({
      by: ["exerciseId"],
      where: {
        session: { userId, status: "completed" },
        exerciseId: { not: null },
        weightKg: { not: null },
        isWarmup: false,
      },
      _count: { _all: true },
      orderBy: { _count: { exerciseId: "desc" } },
      take: 1,
    });

    let featured: {
      exerciseId: string;
      exerciseName: string;
      series: { date: string; maxWeight: number }[];
      pr: number;
    } | null = null;

    const featuredId = setCounts[0]?.exerciseId;
    if (featuredId) {
      const fSets = await prisma.workoutSet.findMany({
        where: {
          session: { userId, status: "completed" },
          exerciseId: featuredId,
          weightKg: { not: null },
          isWarmup: false,
        },
        select: { weightKg: true, exerciseName: true, session: { select: { date: true } } },
        orderBy: { completedAt: "asc" },
      });
      const byDate = new Map<string, number>();
      let name = "";
      for (const s of fSets) {
        name = s.exerciseName;
        byDate.set(s.session.date, Math.max(byDate.get(s.session.date) ?? 0, s.weightKg!));
      }
      const series = [...byDate.entries()].map(([date, maxWeight]) => ({ date, maxWeight })).slice(-8);
      featured = {
        exerciseId: featuredId,
        exerciseName: name,
        series,
        pr: Math.max(0, ...series.map((s) => s.maxWeight)),
      };
    }

    return NextResponse.json({
      weeklyVolume,
      thisWeekVolume,
      lastWeekVolume,
      prs,
      exercises,
      featured,
    });
  } catch (error) {
    console.error("[Training] Error fetching progress:", error);
    return NextResponse.json({ error: "Failed to load progress" }, { status: 500 });
  }
}
