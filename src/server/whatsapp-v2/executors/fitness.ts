/**
 * Executores de treino e estudos: log_workout, log_study + as consultas
 * (queryTraining/queryStudy) que a ferramenta `query` delega.
 *
 * Portados do bot legado para fechar a PARIDADE do v2 — sem eles, um cutover
 * faria o usuário perder "fiz supino 4x10 com 40kg" e "estudei 50 min de
 * matemática", que o v1 já registrava. Reusa os módulos puros de estudos
 * (`@/server/estudos/*`), sem importar nada do legado.
 */

import { recordStudySession } from "@/server/estudos/record-session";
import { computeStudyQueue, startOfWeekBrt, computeStreakDays } from "@/server/estudos/cycle-core";
import type { SessionKind } from "@/types/estudos";
import type { BotContext, Executor } from "../types";
import { prisma, asStr, toNum, entity, dryId, findBestMatch, normalize } from "./shared";

const TRAINING_LINK = "https://lumeonapp.com/training";
const STUDY_LINK = "https://lumeonapp.com/estudos";

// ────────────────────────────── Treino ──────────────────────────────

/** Resolve nome livre → exercício já registrado pelo usuário ou da biblioteca. */
async function resolveExerciseName(userId: string, query: string): Promise<string | null> {
  const logged = await prisma.workoutSet.findMany({
    where: { session: { userId } },
    select: { exerciseName: true },
    distinct: ["exerciseName"],
  });
  const match = findBestMatch(logged.map((s, i) => ({ id: String(i), name: s.exerciseName })), query);
  if (match) return match.name;

  const lib = await prisma.exercise.findMany({
    where: { OR: [{ isGlobal: true }, { createdByUserId: userId }] },
    select: { name: true },
  });
  return findBestMatch(lib.map((e, i) => ({ id: String(i), name: e.name })), query)?.name ?? null;
}

export const log_workout: Executor = async (args, ctx, { dryRun }) => {
  const exerciseName = asStr(args.exercise);
  if (!exerciseName) return { reply: 'Qual exercício você fez? Ex: "fiz supino 4x10 com 40kg" 💪', mutated: false };

  // Aceita séries explícitas ou a forma compacta (setCount × reps com weightKg).
  let sets: { reps: number | null; weightKg: number | null }[] = [];
  if (Array.isArray(args.sets)) {
    sets = (args.sets as Array<Record<string, unknown>>).map((s) => ({ reps: toNum(s.reps), weightKg: toNum(s.weightKg) }));
  } else if (toNum(args.setCount) !== null) {
    const reps = toNum(args.reps);
    const weightKg = toNum(args.weightKg);
    sets = Array.from({ length: Math.max(1, Math.round(toNum(args.setCount) as number)) }, () => ({ reps, weightKg }));
  }
  if (sets.length === 0) return { reply: 'Não entendi as séries. Me manda assim: "fiz supino 4x10 com 40kg" 💪', mutated: false };

  const resolvedName = (await resolveExerciseName(ctx.userId, exerciseName)) || exerciseName;
  const exercise = await prisma.exercise.findFirst({
    where: { nameNormalized: normalize(resolvedName), OR: [{ isGlobal: true }, { createdByUserId: ctx.userId }] },
    select: { id: true, name: true },
  });
  const finalName = exercise?.name || resolvedName;

  let sessionId = dryId("workout-session");
  let existingSets = 0;
  if (!dryRun) {
    // Reaproveita a sessão do dia (ativa ou não) ou cria uma nova.
    const session =
      (await prisma.workoutSession.findFirst({ where: { userId: ctx.userId, date: ctx.today }, orderBy: { startedAt: "desc" } })) ??
      (await prisma.workoutSession.create({
        data: { userId: ctx.userId, date: ctx.today, startedAt: new Date(), status: "active", templateName: "Treino via WhatsApp" },
      }));
    sessionId = session.id;
    existingSets = await prisma.workoutSet.count({ where: { sessionId, exerciseName: finalName } });
    await prisma.workoutSet.createMany({
      data: sets.map((s, i) => ({
        sessionId,
        exerciseName: finalName,
        exerciseId: exercise?.id || null,
        setNumber: existingSets + i + 1,
        reps: s.reps,
        weightKg: s.weightKg,
      })),
    });
  }

  const summary = sets.map((s) => `${s.weightKg != null ? s.weightKg + "kg" : "peso livre"}×${s.reps ?? "?"}`).join(", ");

  // Recorde: compara com sessões finalizadas anteriores (fora esta).
  let prNote = "";
  const maxThis = Math.max(...sets.map((s) => s.weightKg ?? 0));
  if (maxThis > 0) {
    const prev = await prisma.workoutSet.aggregate({
      where: { session: { userId: ctx.userId, status: "completed" }, exerciseName: finalName, isWarmup: false, weightKg: { not: null }, NOT: { sessionId } },
      _max: { weightKg: true },
    });
    if (prev._max.weightKg == null || maxThis > prev._max.weightKg) prNote = `\n🏅 Novo recorde em ${finalName}: ${maxThis}kg! 🔥`;
  }

  return {
    reply: `✅ Anotei ${sets.length} série${sets.length > 1 ? "s" : ""} de *${finalName}*: ${summary}${prNote}`,
    mutated: !dryRun,
    entities: [entity("workout", sessionId, finalName, "logged", ctx.today, { sets: sets.length })],
  };
};

function formatTrainingDate(date: string, today: string): string {
  if (date === today) return "hoje";
  const y = new Date(today + "T12:00:00");
  y.setDate(y.getDate() - 1);
  if (date === y.toISOString().slice(0, 10)) return "ontem";
  return new Date(date + "T12:00:00").toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

function trainingPeriodRange(period: string, today: string): { from: string; to: string; label: string } {
  const todayDate = new Date(today + "T12:00:00");
  switch (period) {
    case "last_7_days": {
      const s = new Date(todayDate);
      s.setDate(s.getDate() - 6);
      return { from: s.toISOString().slice(0, 10), to: today, label: "nos últimos 7 dias" };
    }
    case "month": {
      const s = new Date(todayDate.getFullYear(), todayDate.getMonth(), 1);
      return { from: s.toISOString().slice(0, 10), to: today, label: "neste mês" };
    }
    case "last_month": {
      const s = new Date(todayDate.getFullYear(), todayDate.getMonth() - 1, 1);
      const e = new Date(todayDate.getFullYear(), todayDate.getMonth(), 0);
      return { from: s.toISOString().slice(0, 10), to: e.toISOString().slice(0, 10), label: "no mês passado" };
    }
    case "this_week":
    default: {
      const s = new Date(todayDate);
      const dow = s.getDay() || 7;
      s.setDate(s.getDate() - dow + 1);
      return { from: s.toISOString().slice(0, 10), to: today, label: "esta semana" };
    }
  }
}

/** Consultas de treino (read-only) — chamada pela ferramenta `query`. */
export async function queryTraining(args: Record<string, unknown>, ctx: BotContext): Promise<string> {
  const metric = asStr(args.metric) || "templates";
  const exerciseQuery = asStr(args.exercise) ?? null;

  if (metric === "today_workout") {
    const plan = await prisma.trainingPlan.findUnique({ where: { userId: ctx.userId } });
    if (!plan) {
      const templates = await prisma.workoutTemplate.findMany({
        where: { userId: ctx.userId, isActive: true },
        select: { name: true, label: true },
        orderBy: { position: "asc" },
      });
      if (templates.length === 0) return `Você ainda não tem plano de treino nem fichas montadas. Monta a sua em ${TRAINING_LINK} 💪`;
      const list = templates.map((t) => `  • ${t.label ? t.label + " — " : ""}${t.name}`).join("\n");
      return `Você não tem cronograma semanal definido, mas tem estas fichas:\n${list}\n\nEscolhe uma e bora! 💪`;
    }
    const planJson = plan.planJson as unknown as {
      weeklySchedule?: { day: string; templateLabel: string | null }[];
      templates?: { label: string; name: string; exercises: { exerciseName: string; sets: number; reps: string }[] }[];
    };
    const DAY_NAMES = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
    const todayName = DAY_NAMES[new Date(ctx.today + "T12:00:00").getDay()];
    const dayEntry = (planJson.weeklySchedule || []).find((d) => d.day === todayName);
    if (!dayEntry || !dayEntry.templateLabel) return `Hoje (${todayName}) é dia de descanso no seu plano. 😌 Aproveita pra recuperar!`;
    const tpl = (planJson.templates || []).find((t) => t.label === dayEntry.templateLabel || t.name === dayEntry.templateLabel);
    if (!tpl) return `Hoje (${todayName}) é treino *${dayEntry.templateLabel}*. Vê os detalhes em ${TRAINING_LINK} 💪`;
    const lines = [`🏋️ *Treino de hoje (${todayName}): ${tpl.name}*`];
    for (const ex of tpl.exercises) lines.push(`  • ${ex.exerciseName} — ${ex.sets}x${ex.reps}`);
    return lines.join("\n");
  }

  if (metric === "last_session") {
    const last = await prisma.workoutSession.findFirst({
      where: { userId: ctx.userId, status: "completed" },
      orderBy: { startedAt: "desc" },
      include: { sets: { where: { isWarmup: false }, orderBy: [{ exerciseName: "asc" }, { setNumber: "asc" }] } },
    });
    if (!last) return "Não encontrei nenhum treino finalizado ainda. Bora começar? 💪";
    const lines = [`🏋️ *Último treino — ${last.templateName || "Treino"} (${formatTrainingDate(last.date, ctx.today)})*`];
    const byExercise = new Map<string, { reps: number | null; weightKg: number | null }[]>();
    for (const s of last.sets) {
      if (!byExercise.has(s.exerciseName)) byExercise.set(s.exerciseName, []);
      byExercise.get(s.exerciseName)!.push({ reps: s.reps, weightKg: s.weightKg });
    }
    for (const [name, sets] of byExercise) {
      lines.push(`  • ${name}: ${sets.map((s) => `${s.weightKg != null ? s.weightKg + "kg" : "—"}×${s.reps ?? "?"}`).join(", ")}`);
    }
    if (last.durationSec) lines.push(`\n⏱️ Duração: ${Math.round(last.durationSec / 60)}min`);
    return lines.join("\n");
  }

  if (metric === "exercise_history") {
    if (!exerciseQuery) return 'Qual exercício você quer consultar? Ex: "qual minha carga no supino?"';
    const resolved = await resolveExerciseName(ctx.userId, exerciseQuery);
    if (!resolved) return `Não encontrei registros de "${exerciseQuery}". Quando treinar, me manda "fiz ${exerciseQuery} 3x10 com Xkg" que eu anoto! 💪`;
    const sets = await prisma.workoutSet.findMany({
      where: { session: { userId: ctx.userId, status: "completed" }, exerciseName: resolved, isWarmup: false, weightKg: { not: null } },
      orderBy: { completedAt: "desc" },
      take: 30,
      select: { reps: true, weightKg: true, session: { select: { date: true } } },
    });
    if (sets.length === 0) return `Você tem "${resolved}" mas ainda sem cargas registradas. 💪`;
    const max = Math.max(...sets.map((s) => s.weightKg!));
    const byDate = new Map<string, { reps: number | null; weightKg: number | null }[]>();
    for (const s of sets) {
      const d = s.session.date;
      if (!byDate.has(d)) byDate.set(d, []);
      if (byDate.get(d)!.length < 5) byDate.get(d)!.push({ reps: s.reps, weightKg: s.weightKg });
    }
    const lines = [`🏋️ *${resolved}*`, `🏅 Recorde (PR): ${max}kg`];
    let shown = 0;
    for (const [date, ds] of byDate) {
      if (shown >= 3) break;
      lines.push(`  ${formatTrainingDate(date, ctx.today)}: ${ds.map((s) => `${s.weightKg}kg×${s.reps ?? "?"}`).join(", ")}`);
      shown++;
    }
    return lines.join("\n");
  }

  if (metric === "pr") {
    if (exerciseQuery) {
      const resolved = await resolveExerciseName(ctx.userId, exerciseQuery);
      if (!resolved) return `Não encontrei registros de "${exerciseQuery}" pra calcular seu recorde. 💪`;
      const agg = await prisma.workoutSet.aggregate({
        where: { session: { userId: ctx.userId, status: "completed" }, exerciseName: resolved, isWarmup: false, weightKg: { not: null } },
        _max: { weightKg: true },
      });
      if (agg._max.weightKg == null) return `Ainda sem carga registrada em "${resolved}". 💪`;
      return `🏅 Seu recorde no *${resolved}* é ${agg._max.weightKg}kg! 🔥`;
    }
    const grouped = await prisma.workoutSet.groupBy({
      by: ["exerciseName"],
      where: { session: { userId: ctx.userId, status: "completed" }, isWarmup: false, weightKg: { not: null } },
      _max: { weightKg: true },
    });
    if (grouped.length === 0) return "Você ainda não tem recordes registrados. Bora treinar! 💪";
    const lines = ["🏅 *Seus recordes (PRs):*"];
    for (const g of grouped.filter((g) => g._max.weightKg != null).sort((a, b) => b._max.weightKg! - a._max.weightKg!).slice(0, 10)) {
      lines.push(`  • ${g.exerciseName}: ${g._max.weightKg}kg`);
    }
    return lines.join("\n");
  }

  if (metric === "frequency") {
    const { from, to, label } = trainingPeriodRange(asStr(args.period) || "this_week", ctx.today);
    const count = await prisma.workoutSession.count({ where: { userId: ctx.userId, status: "completed", date: { gte: from, lte: to } } });
    if (count === 0) return `Você não registrou treinos ${label}. Bora mudar isso? 💪`;
    return `🏋️ Você treinou *${count}x* ${label}! ${count >= 3 ? "Tá voando! 🔥" : "Bora manter o ritmo! 💪"}`;
  }

  const templates = await prisma.workoutTemplate.findMany({
    where: { userId: ctx.userId, isActive: true },
    select: { name: true, label: true, _count: { select: { exercises: true } } },
    orderBy: { position: "asc" },
  });
  if (templates.length === 0) return `Você ainda não montou nenhuma ficha de treino. Cria a sua em ${TRAINING_LINK} 💪`;
  const lines = ["🏋️ *Suas fichas de treino:*"];
  for (const t of templates) lines.push(`  • ${t.label ? t.label + " — " : ""}${t.name} (${t._count.exercises} exercícios)`);
  return lines.join("\n");
}

// ────────────────────────────── Estudos ──────────────────────────────

export const log_study: Executor = async (args, ctx, { dryRun }) => {
  const subjectQuery = asStr(args.subject);
  const minutesRaw = toNum(args.minutes);
  const minutes = minutesRaw !== null ? Math.round(minutesRaw) : 0;
  if (minutes < 1) return { reply: 'Quanto tempo você estudou? Ex: "estudei 50 minutos de matemática" 📚', mutated: false };
  if (minutes > 720) return { reply: "Mais de 12 horas? 👀 Me manda o tempo real da sessão que eu registro.", mutated: false };

  const plan = await prisma.studyPlan.findFirst({
    where: { userId: ctx.userId, status: "active" },
    orderBy: { createdAt: "desc" },
    include: { subjects: { orderBy: { position: "asc" }, select: { id: true, name: true, topics: { select: { id: true, name: true } } } } },
  });
  if (!plan) return { reply: `Você ainda não tem um plano de estudos! Crie em ${STUDY_LINK} e depois é só me contar o que estudou. 📚`, mutated: false };

  let subject: { id: string; name: string; topics: { id: string; name: string }[] } | null = null;
  if (subjectQuery && plan.subjects.length > 0) {
    const match = findBestMatch(plan.subjects.map((s) => ({ id: s.id, name: s.name })), subjectQuery);
    subject = match ? plan.subjects.find((s) => s.id === match.id) ?? null : null;
    if (!subject) {
      return { reply: `Não achei a matéria "${subjectQuery}" no seu plano. Suas matérias: ${plan.subjects.map((s) => s.name).join(", ")}. De qual delas foi o estudo?`, mutated: false };
    }
  }

  // Tópico (opcional) — é ele que liga à revisão espaçada.
  let topicId: string | null = null;
  let topicNote = "";
  const topicQuery = asStr(args.topic);
  if (topicQuery && subject) {
    const tMatch = findBestMatch(subject.topics, topicQuery);
    if (tMatch) topicId = tMatch.id;
    else topicNote = `\n(não achei o tópico "${topicQuery}" no plano — registrei na matéria)`;
  }

  const KINDS: SessionKind[] = ["theory", "exercises", "review", "simulation"];
  const kind: SessionKind = KINDS.includes(args.kind as SessionKind) ? (args.kind as SessionKind) : "theory";
  const where = subject ? ` de *${subject.name}*` : "";

  if (dryRun) {
    return {
      reply: `✅ Sessão registrada: ${minutes} min${where}${topicNote}`,
      mutated: false,
      entities: [entity("study", dryId("study"), subject?.name ?? "estudo", "logged", ctx.today, { minutes })],
    };
  }

  const result = await recordStudySession({
    userId: ctx.userId,
    planId: plan.id,
    subjectId: subject?.id ?? null,
    topicId,
    durationSec: minutes * 60,
    kind,
    planWeeklyHours: plan.weeklyHours,
  });

  const extras: string[] = [];
  if (result.reviewCompleted) extras.push("revisão do tópico concluída ✓");
  else if (result.reviewScheduled) extras.push("1ª revisão agendada pra amanhã 🔁");
  if (result.weekGoalReached) extras.push("🎯 meta semanal batida!");
  if (result.leveledUp) extras.push(`⬆️ Level ${result.newLevel}: ${result.newTitle}!`);
  for (const b of result.newBadges) extras.push(`🏅 Badge: ${b.badge.name}`);
  const extraLine = extras.length ? `\n${extras.join(" · ")}` : "";

  return {
    reply: `✅ Sessão registrada: ${minutes} min${where} (+${result.xp} XP, +${result.coins} 🪙)${extraLine}${topicNote}`,
    mutated: true,
    entities: [entity("study", plan.id, subject?.name ?? "estudo", "logged", ctx.today, { minutes, kind })],
  };
};

/** Consultas de estudo (read-only) — chamada pela ferramenta `query`. */
export async function queryStudy(args: Record<string, unknown>, ctx: BotContext): Promise<string> {
  const metric = asStr(args.metric) || "today";

  const plan = await prisma.studyPlan.findFirst({
    where: { userId: ctx.userId, status: "active" },
    orderBy: { createdAt: "desc" },
    include: {
      subjects: { orderBy: { position: "asc" }, select: { id: true, name: true, color: true, weight: true, position: true, topics: { select: { status: true } } } },
    },
  });
  if (!plan) return `Você ainda não tem um plano de estudos! Crie o seu em ${STUDY_LINK} — a IA monta tudo a partir do seu objetivo. 📚`;

  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (metric === "reviews") {
    const reviews = await prisma.studyReview.findMany({
      where: { userId: ctx.userId, status: "pending", scheduledFor: { lte: endOfToday } },
      orderBy: { scheduledFor: "asc" },
      take: 6,
      include: { topic: { select: { name: true, subject: { select: { name: true } } } } },
    });
    if (reviews.length === 0) return "Nenhuma revisão pendente para hoje. Tudo em dia! 🎉";
    const lines = reviews.slice(0, 5).map((r) => `• ${r.topic.name}${r.topic.subject?.name ? ` (${r.topic.subject.name})` : ""} — ${r.intervalDays}d`);
    return `🔁 Revisões de hoje:\n${lines.join("\n")}${reviews.length > 5 ? "\n…e tem mais!" : ""}\n\nResolve em ${STUDY_LINK} e me conta! 💪`;
  }

  if (metric === "progress") {
    const topics = plan.subjects.flatMap((s) => s.topics);
    const done = topics.filter((t) => t.status === "done" || t.status === "mastered").length;
    const pct = topics.length ? Math.round((done / topics.length) * 100) : 0;
    const weekStart = startOfWeekBrt(now);
    const [weekAgg, streakSessions] = await Promise.all([
      prisma.studySession.aggregate({ where: { userId: ctx.userId, planId: plan.id, date: { gte: weekStart } }, _sum: { durationSec: true } }),
      prisma.studySession.findMany({ where: { userId: ctx.userId, date: { gte: new Date(now.getTime() - 120 * 24 * 3600 * 1000) } }, select: { date: true } }),
    ]);
    const weekH = Math.round(((weekAgg._sum.durationSec ?? 0) / 3600) * 10) / 10;
    const streak = computeStreakDays(streakSessions.map((s) => s.date), now);
    const goalLine = plan.weeklyHours ? ` de ${plan.weeklyHours}h da meta` : "";
    const streakLine = streak > 1 ? `\n🔥 Streak de estudo: ${streak} dias` : "";
    return `📚 *${plan.title}*\n✅ ${done}/${topics.length} tópicos concluídos (${pct}%)\n⏱️ Essa semana: ${weekH}h${goalLine}${streakLine}`;
  }

  if (metric === "frequency") {
    const weekStart = startOfWeekBrt(now);
    const agg = await prisma.studySession.aggregate({ where: { userId: ctx.userId, date: { gte: weekStart } }, _sum: { durationSec: true }, _count: true });
    const h = Math.round(((agg._sum.durationSec ?? 0) / 3600) * 10) / 10;
    if (!agg._count) return "Você ainda não estudou essa semana. Que tal uma sessão agora? 📚";
    return `Essa semana você estudou ${h}h em ${agg._count} ${agg._count === 1 ? "sessão" : "sessões"}. 📚`;
  }

  // "today" (padrão): fila do ciclo + revisões pendentes
  const weekStart = startOfWeekBrt(now);
  const [weekPerSubject, reviewsDue] = await Promise.all([
    prisma.studySession.groupBy({
      by: ["subjectId"],
      where: { userId: ctx.userId, planId: plan.id, subjectId: { not: null }, date: { gte: weekStart } },
      _sum: { durationSec: true },
    }),
    prisma.studyReview.count({ where: { userId: ctx.userId, status: "pending", scheduledFor: { lte: endOfToday } } }),
  ]);
  const weekSecMap = new Map(weekPerSubject.map((p) => [p.subjectId, p._sum.durationSec ?? 0]));
  const queue = computeStudyQueue(
    plan.subjects.map((s) => ({ id: s.id, name: s.name, color: s.color, weight: s.weight, position: s.position, weekSeconds: weekSecMap.get(s.id) ?? 0 })),
  );
  if (queue.length === 0) return `Seu plano *${plan.title}* ainda não tem matérias. Adicione em ${STUDY_LINK} 📚`;
  const first = queue[0];
  const next = queue.slice(1, 3).map((q) => q.name);
  const reasonText =
    first.reason === "no_study_yet" ? "ainda sem estudo essa semana" : first.reason === "behind_target" ? "abaixo da fatia ideal da semana" : "em dia";
  const nextLine = next.length ? `\nDepois: ${next.join(", ")}` : "";
  const reviewLine = reviewsDue > 0 ? `\n🔁 ${reviewsDue} ${reviewsDue === 1 ? "revisão esperando" : "revisões esperando"} hoje` : "";
  return `📚 Agora no ciclo: *${first.name}* (${reasonText})${nextLine}${reviewLine}\n\nQuando terminar, me fala "estudei X minutos de ${first.name}" que eu registro! ✍️`;
}
