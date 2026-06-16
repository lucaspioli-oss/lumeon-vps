import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { sendUserChannels } from "@/lib/user-channels";
import { isInQuietHours } from "@/server/estudos/activity-alerts-core";
import { dayKeyBrt } from "@/server/estudos/cycle-core";

/**
 * POST /api/cron/study-reviews
 * GET  /api/cron/study-reviews
 *
 * Digest diário de revisões espaçadas (módulo Estudos): para cada usuário com
 * revisões pendentes devidas até o fim de hoje, envia UM lembrete por dia como
 * push, com fallback WhatsApp (prefer-push, exige opt-in de WhatsApp).
 * Sem este lembrete o diferencial do módulo (1·7·30·90 dias) só funciona para
 * quem abre o app por conta própria.
 *
 * Agendado 2x/dia no crontab (09h e 14h BRT): quem estava em quiet hours no
 * primeiro disparo recebe no segundo. Dedupe por NotificationLog com
 * dedupeKey `study_review_daily:{userId}:{YYYY-MM-DD}` (dia BRT) — o segundo
 * run não reenvia para quem já recebeu.
 * Auth: `Authorization: Bearer <CRON_SECRET>` (mesma chave dos demais crons).
 */

const MAX_USERS_PER_RUN = 500;

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date();
  const now = startedAt;
  const dayKey = dayKeyBrt(now);

  try {
    const endOfToday = new Date(now);
    endOfToday.setHours(23, 59, 59, 999);

    // Revisões devidas agrupadas por usuário (inclui atrasadas)
    const grouped = await prisma.studyReview.groupBy({
      by: ["userId"],
      where: { status: "pending", scheduledFor: { lte: endOfToday } },
      _count: true,
    });
    const userIds = grouped.slice(0, MAX_USERS_PER_RUN).map((g) => g.userId);

    let sent = 0;
    let deferred = 0;
    let deduped = 0;
    let undelivered = 0;

    if (userIds.length > 0) {
      const [settingsList, alreadySent] = await Promise.all([
        prisma.settings.findMany({
          where: { userId: { in: userIds } },
          select: { userId: true, notifQuietStart: true, notifQuietEnd: true },
        }),
        prisma.notificationLog.findMany({
          where: { dedupeKey: { in: userIds.map((id) => `study_review_daily:${id}:${dayKey}`) } },
          select: { dedupeKey: true },
        }),
      ]);
      const quietByUser = new Map(settingsList.map((s) => [s.userId, s] as const));
      const sentKeys = new Set(alreadySent.map((l) => l.dedupeKey));

      // Sequencial: respeita o rate-limit do WhatsApp (igual ao notification-engine)
      for (const userId of userIds) {
        try {
          const dedupeKey = `study_review_daily:${userId}:${dayKey}`;
          if (sentKeys.has(dedupeKey)) {
            deduped++;
            continue;
          }

          const s = quietByUser.get(userId);
          if (isInQuietHours(s?.notifQuietStart, s?.notifQuietEnd, now)) {
            deferred++; // próximo run do dia tenta de novo
            continue;
          }

          // Os 3 primeiros tópicos para dar concretude à mensagem
          const reviews = await prisma.studyReview.findMany({
            where: { userId, status: "pending", scheduledFor: { lte: endOfToday } },
            orderBy: { scheduledFor: "asc" },
            take: 4,
            select: {
              topic: {
                select: { name: true, subject: { select: { name: true } } },
              },
            },
          });
          const total = grouped.find((g) => g.userId === userId)?._count ?? reviews.length;
          if (total === 0) continue;

          const names = reviews
            .slice(0, 3)
            .map((r) => `${r.topic.name}${r.topic.subject?.name ? ` (${r.topic.subject.name})` : ""}`);
          const extra = total - names.length;
          const list = names.join(", ") + (extra > 0 ? ` e mais ${extra}` : "");

          const title = "📚 Revisões de hoje";
          const body =
            total === 1
              ? `Hora de fixar o conteúdo: revise ${list}. Leva poucos minutos! 🔁`
              : `Você tem ${total} revisões para fixar o conteúdo: ${list}. Bora? 🔁`;

          let delivered = false;
          try {
            const res = await sendUserChannels({
              userId,
              title,
              body,
              data: { kind: "study_review_daily", url: "/estudos" },
              mode: "prefer-push",
              requireWhatsAppOptIn: true,
            });
            delivered = res.pushSent || res.whatsappSent;
          } catch (err) {
            console.error("[cron/study-reviews] send failed", userId, err);
          }

          if (delivered) sent++;
          else undelivered++;

          // Log marca o dia como tratado (mesmo sem canal — evita martelar quem
          // não tem push nem WhatsApp a cada run)
          try {
            await prisma.notificationLog.create({
              data: {
                userId,
                category: "study_review_daily",
                title,
                body,
                dedupeKey,
                status: delivered ? "sent" : "failed",
                errorMessage: delivered ? undefined : "no_channel_delivered",
                sentAt: delivered ? now : undefined,
              },
            });
          } catch {
            /* noop — log não é crítico */
          }
        } catch (err) {
          console.error("[cron/study-reviews] error on user", userId, err);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      usersWithReviews: userIds.length,
      sent,
      deferred,
      deduped,
      undelivered,
    });
  } catch (error) {
    console.error("[cron/study-reviews] failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
