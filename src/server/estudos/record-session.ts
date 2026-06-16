/**
 * Registro de sessão de estudo — service compartilhado entre a rota
 * POST /api/estudos/sessions e o bot do WhatsApp ("estudei 1h de matemática").
 *
 * Concentra TODA a regra de negócio: criação da sessão, agendamento/conclusão
 * de revisão espaçada, XP proporcional à duração, detecção de meta semanal,
 * level-up e badges. Caller é responsável por validar ownership dos ids.
 */

import { prisma } from "@/lib/db";
import { REWARDS, studySessionXp } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import type { NewBadgeUnlock } from "@/types";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { scheduleReviewsForTopic, completeDueReviewForTopic } from "@/server/estudos/reviews";
import { startOfWeekBrt } from "@/server/estudos/cycle-core";
import type { SessionKind } from "@/types/estudos";

export interface RecordSessionInput {
  userId: string;
  planId: string | null;
  subjectId: string | null;
  topicId: string | null;
  durationSec: number;
  kind: SessionKind;
  questionsTotal?: number | null;
  questionsCorrect?: number | null;
  notes?: string | null;
  /** weeklyHours do plano (para detectar meta batida); null = sem meta. */
  planWeeklyHours?: number | null;
}

export interface RecordSessionResult {
  sessionId: string;
  xp: number;
  coins: number;
  reviewScheduled: boolean;
  reviewCompleted: boolean;
  weekGoalReached: boolean;
  leveledUp: boolean;
  newLevel: number;
  newTitle: string;
  newBadges: NewBadgeUnlock[];
}

export async function recordStudySession(input: RecordSessionInput): Promise<RecordSessionResult> {
  const { userId, planId, subjectId, topicId, kind } = input;
  const dur = Math.round(input.durationSec);

  const created = await prisma.studySession.create({
    data: {
      userId,
      planId: planId || null,
      subjectId: subjectId || null,
      topicId: topicId || null,
      durationSec: dur,
      kind,
      questionsTotal: typeof input.questionsTotal === "number" ? input.questionsTotal : null,
      questionsCorrect: typeof input.questionsCorrect === "number" ? input.questionsCorrect : null,
      notes: typeof input.notes === "string" && input.notes.trim() ? input.notes.trim() : null,
      status: "completed",
      finishedAt: new Date(),
    },
  });

  // Revisão espaçada: sessão de estudo agenda a 1ª revisão do tópico; sessão
  // do tipo "review" completa a revisão pendente — um fluxo só, não dois.
  let reviewScheduled = false;
  let reviewCompleted = false;
  if (topicId && kind !== "review") {
    reviewScheduled = await scheduleReviewsForTopic(userId, topicId).catch(() => false);
  } else if (topicId && kind === "review") {
    reviewCompleted = await completeDueReviewForTopic(userId, topicId).catch(() => false);
  }

  // Meta semanal: detecta se ESTA sessão cruzou a meta de horas do plano
  let weekGoalReached = false;
  if (planId && input.planWeeklyHours && input.planWeeklyHours > 0) {
    const weekStart = startOfWeekBrt();
    const weekAgg = await prisma.studySession.aggregate({
      where: { userId, planId, date: { gte: weekStart } },
      _sum: { durationSec: true },
    });
    const weekTotal = weekAgg._sum.durationSec ?? 0; // já inclui a sessão criada
    const goalSec = input.planWeeklyHours * 3600;
    weekGoalReached = weekTotal >= goalSec && weekTotal - dur < goalSec;
  }

  // XP/coins: proporcional à duração + bônus de revisão/meta
  let xpEarned = studySessionXp(dur);
  let coinsEarned = REWARDS.STUDY_SESSION_COMPLETE.coins;
  if (reviewCompleted) {
    xpEarned += REWARDS.STUDY_REVIEW_DONE.xp;
    coinsEarned += REWARDS.STUDY_REVIEW_DONE.coins;
  }
  if (weekGoalReached) {
    xpEarned += REWARDS.STUDY_GOAL_WEEK.xp;
    coinsEarned += REWARDS.STUDY_GOAL_WEEK.coins;
  }

  const stats = await prisma.userStats.findUnique({ where: { userId } });
  const prevXp = stats?.totalXp ?? 0;
  const newXp = prevXp + xpEarned;
  const levelInfo = getLevelInfo(newXp);
  const levelUp = checkLevelUp(prevXp, newXp);

  await prisma.userStats.upsert({
    where: { userId },
    create: {
      userId,
      totalXp: xpEarned,
      totalCoins: coinsEarned,
      level: levelInfo.level,
      title: levelInfo.title,
      globalStreak: 0,
    },
    update: {
      totalXp: { increment: xpEarned },
      totalCoins: { increment: coinsEarned },
      level: levelInfo.level,
      title: levelInfo.title,
    },
  });

  logAudit({
    userId,
    action: "xp_earn",
    amount: xpEarned,
    field: "totalXp",
    before: prevXp,
    after: newXp,
    source: "estudos",
    detail: `Sessão de estudo (${Math.round(dur / 60)} min)${reviewCompleted ? " + revisão" : ""}${weekGoalReached ? " + meta semanal" : ""}`,
  }).catch(() => {});

  if (levelUp.leveledUp) {
    logAudit({
      userId,
      action: "level_up",
      amount: levelUp.newLevel,
      field: "level",
      before: stats?.level ?? 1,
      after: levelUp.newLevel,
      source: "estudos",
      detail: `Level ${levelUp.newLevel}: ${levelUp.newTitle}`,
      snapshot: true,
    }).catch(() => {});
  }

  const newBadges = await checkBadges(userId, "estudos");

  return {
    sessionId: created.id,
    xp: xpEarned,
    coins: coinsEarned,
    reviewScheduled,
    reviewCompleted,
    weekGoalReached,
    leveledUp: levelUp.leveledUp,
    newLevel: levelUp.newLevel,
    newTitle: levelUp.newTitle,
    newBadges,
  };
}
