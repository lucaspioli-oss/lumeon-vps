/**
 * Revisão espaçada (Fase 3).
 *
 * Modelo incremental: ao estudar um tópico, agenda-se a 1ª revisão (stage 0).
 * Ao concluir cada revisão, agenda-se a próxima com intervalo maior. Após o
 * último estágio, o tópico é considerado consolidado e não gera mais revisões.
 *
 * Intervalos (dias) por estágio — curva de esquecimento clássica.
 */

import { prisma } from "@/lib/db";

export const REVIEW_INTERVALS = [1, 7, 30, 90] as const;

function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

/**
 * Agenda a primeira revisão de um tópico, se ainda não houver nenhuma pendente.
 * Idempotente: não cria duplicatas enquanto houver uma revisão pendente.
 */
export async function scheduleReviewsForTopic(userId: string, topicId: string): Promise<void> {
  const pending = await prisma.studyReview.findFirst({
    where: { userId, topicId, status: "pending" },
    select: { id: true },
  });
  if (pending) return;

  // Quantas revisões já foram concluídas define o próximo estágio
  const doneCount = await prisma.studyReview.count({
    where: { userId, topicId, status: "done" },
  });
  const stage = Math.min(doneCount, REVIEW_INTERVALS.length - 1);
  const intervalDays = REVIEW_INTERVALS[stage];

  await prisma.studyReview.create({
    data: {
      userId,
      topicId,
      stage,
      intervalDays,
      scheduledFor: addDays(new Date(), intervalDays),
      status: "pending",
    },
  });
}

/**
 * Marca uma revisão como concluída (ou pulada) e, se concluída, agenda a próxima.
 * Retorna `false` se a revisão não pertence ao usuário.
 */
export async function completeReview(
  userId: string,
  reviewId: string,
  outcome: "done" | "skipped",
): Promise<boolean> {
  const review = await prisma.studyReview.findFirst({
    where: { id: reviewId, userId },
    select: { id: true, topicId: true, stage: true, status: true },
  });
  if (!review) return false;
  if (review.status !== "pending") return true; // idempotente

  await prisma.studyReview.update({
    where: { id: reviewId },
    data: { status: outcome, completedAt: new Date() },
  });

  // Agenda o próximo estágio apenas quando a revisão foi de fato concluída
  if (outcome === "done") {
    const nextStage = review.stage + 1;
    if (nextStage < REVIEW_INTERVALS.length) {
      const intervalDays = REVIEW_INTERVALS[nextStage];
      await prisma.studyReview.create({
        data: {
          userId,
          topicId: review.topicId,
          stage: nextStage,
          intervalDays,
          scheduledFor: addDays(new Date(), intervalDays),
          status: "pending",
        },
      });
    }
  }

  return true;
}
