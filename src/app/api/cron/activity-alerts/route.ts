import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { sendUserChannels } from "@/lib/user-channels";
import {
  decideAlertAction,
  isInQuietHours,
  buildAlertMessage,
} from "@/server/estudos/activity-alerts-core";

/**
 * POST /api/cron/activity-alerts
 * GET  /api/cron/activity-alerts
 *
 * Fase 2 do Moodle "opt-in de prazos" (item #7): drena os ActivityAlert pendentes já
 * vencidos (sentAt null, scheduledFor <= now) e dispara o lembrete da entrega/prova como
 * push, com fallback WhatsApp (prefer-push, exige opt-in de WhatsApp). Disparado pelo
 * crontab do sistema. Auth: `Authorization: Bearer <CRON_SECRET>` (mesma chave dos demais
 * crons), validado em tempo constante ANTES de qualquer trabalho.
 *
 * Um alerta referencia UM alvo: activity (assign/quiz real do Moodle) OU scheduleItem
 * (entrega/prova da EMENTA fundida na aba de entregas — syllabus-activities-core.ts).
 * Para itens da ementa o "prazo" é a data do cronograma (12:00Z) e o push de prova usa
 * fraseado próprio ("é em" em vez de "vence em").
 *
 * Por alerta a decisão (pura, testável) vive em activity-alerts-core.decideAlertAction:
 *   suppress (prazo passado/ausente) | defer (quiet hours) | send.
 * Idempotência: todo alerta tratado recebe sentAt=now (send ou suppress) e nunca reenvia;
 * só "defer" fica pendente, drenado no próximo run quando a janela silenciosa fecha.
 */

const BATCH = 200;

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date();
  const now = startedAt;

  try {
    const pending = await prisma.activityAlert.findMany({
      where: { sentAt: null, scheduledFor: { lte: now } },
      orderBy: { scheduledFor: "asc" },
      take: BATCH,
      select: {
        id: true,
        userId: true,
        activityId: true,
        scheduleItemId: true,
        offsetMinutes: true,
        activity: {
          select: {
            title: true,
            moodleUrl: true,
            dueDate: true,
            studySubject: {
              select: {
                name: true,
                moodleCourse: { select: { shortName: true } },
              },
            },
          },
        },
        scheduleItem: {
          select: {
            type: true,
            title: true,
            date: true,
            studySubject: {
              select: {
                name: true,
                moodleCourse: { select: { shortName: true } },
              },
            },
          },
        },
      },
    });

    let sent = 0;
    let suppressed = 0;
    let deferred = 0;
    let undelivered = 0;

    if (pending.length > 0) {
      // Quiet hours dos usuários do lote em uma query (pushEnabled é resolvido dentro do
      // sendUserChannels). Mapa userId → janela silenciosa.
      const userIds = [...new Set(pending.map((p) => p.userId))];
      const settingsList = await prisma.settings.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, notifQuietStart: true, notifQuietEnd: true },
      });
      const quietByUser = new Map(settingsList.map((s) => [s.userId, s] as const));

      // Sequencial: respeita o rate-limit do WhatsApp (igual ao notification-engine).
      for (const alert of pending) {
        try {
          // Alvo: atividade real (dueDate) OU item da ementa (date do cronograma).
          const due = alert.activity?.dueDate ?? alert.scheduleItem?.date ?? null;
          const s = quietByUser.get(alert.userId);
          const inQuiet = isInQuietHours(s?.notifQuietStart, s?.notifQuietEnd, now);
          const action = decideAlertAction({ dueDate: due, now, inQuietHours: inQuiet });

          if (action === "defer") {
            deferred++;
            continue; // deixa pendente; próximo run drena após a janela fechar
          }

          if (action === "suppress") {
            await prisma.activityAlert.update({ where: { id: alert.id }, data: { sentAt: now } });
            suppressed++;
            continue;
          }

          // action === "send"
          const target = alert.activity ?? alert.scheduleItem;
          const subject =
            target?.studySubject?.moodleCourse?.shortName ??
            target?.studySubject?.name ??
            "Faculdade";
          const msg = buildAlertMessage({
            subject,
            activityTitle: target?.title ?? "Atividade",
            moodleUrl: alert.activity?.moodleUrl ?? null,
            // O id que o app conhece pela aba de entregas (schedule item id p/ ementa).
            activityId: alert.activityId ?? alert.scheduleItemId ?? "",
            offsetMinutes: alert.offsetMinutes,
            eventKind: alert.scheduleItem?.type === "exam" ? "exam" : "due",
          });

          let delivered = false;
          try {
            const res = await sendUserChannels({
              userId: alert.userId,
              title: msg.title,
              body: msg.body,
              data: msg.data,
              mode: "prefer-push",
              requireWhatsAppOptIn: true,
            });
            delivered = res.pushSent || res.whatsappSent;
          } catch (err) {
            console.error("[cron/activity-alerts] send failed", alert.id, err);
          }

          // Marca como tratado mesmo se nenhum canal entregou (push off + sem WhatsApp):
          // senão o alerta fica preso no lote a cada run. Idempotência > reentrega.
          await prisma.activityAlert.update({ where: { id: alert.id }, data: { sentAt: now } });
          if (delivered) sent++;
          else undelivered++;

          // Log best-effort (observabilidade/admin). dedupeKey único por alerta; um conflito
          // (ou log indisponível) não pode quebrar o drain.
          try {
            await prisma.notificationLog.create({
              data: {
                userId: alert.userId,
                category: "moodle_activity_alert",
                title: msg.title,
                body: msg.body,
                dedupeKey: `moodle_activity_alert:${alert.id}`,
                status: delivered ? "sent" : "failed",
                errorMessage: delivered ? undefined : "no_channel_delivered",
                sentAt: delivered ? now : undefined,
              },
            });
          } catch {
            /* noop — log não é crítico p/ o drain */
          }
        } catch (err) {
          console.error("[cron/activity-alerts] error on alert", alert.id, err);
        }
      }
    }

    return NextResponse.json({
      ok: true,
      startedAt: startedAt.toISOString(),
      finishedAt: new Date().toISOString(),
      scanned: pending.length,
      sent,
      suppressed,
      deferred,
      undelivered,
    });
  } catch (error) {
    console.error("[cron/activity-alerts] failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
