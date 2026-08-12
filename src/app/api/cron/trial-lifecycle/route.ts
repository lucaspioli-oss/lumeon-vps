import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { isAdmin } from "@/lib/admin";
import {
  sendTrialDay1Email,
  sendTrialDay3Email,
  sendTrialDay5Email,
  sendTrialDay6Email,
  sendPaidDay2Email,
  sendPaidDay14Email,
  sendRenewalPreEmail,
  sendWinbackEmail,
} from "@/lib/email-lifecycle";

/**
 * GET/POST /api/cron/trial-lifecycle
 *
 * Funil de e-mails de lifecycle (ativação no trial → conversão → 1º mês →
 * win-back). Só E-MAIL nesta fase (multicanal depois). Segmenta por estágio +
 * atividade + canal e dispara 1 e-mail por usuário/execução.
 *
 *  - Dedup: NotificationLog.dedupeKey = `${emailKey}_${userId}` (1 envio/estágio
 *    por usuário, padrão do dunning). Só grava o log quando o envio dá certo →
 *    falha transitória da Resend é re-tentada na próxima execução.
 *  - Opt-out: pula quem tem Settings.emailOptOut = true (LGPD). Transacionais
 *    (welcome/dunning/reset) NÃO passam por aqui.
 *  - Exclui isTestUser e admins (ADMIN_EMAILS).
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Agendamento: crontab da VPS (NÃO há vercel.json). Ativação é do @devops.
 * Sugestão 2x/dia (o dedup garante 1 envio por estágio):
 *   0 13,20 * * * curl -fsS --max-time 300 -H "Authorization: Bearer $CRON_SECRET" \
 *     https://lumeonapp.com/api/cron/trial-lifecycle >> /var/log/lumeon-lifecycle.log 2>&1
 */

const DAY_MS = 86_400_000;
const DORMANT_MS = 48 * 60 * 60 * 1000; // sem atividade há >48h = dormant
const TRIAL_DAYS = 7;

const floorDays = (laterMs: number, earlier: Date) => Math.floor((laterMs - earlier.getTime()) / DAY_MS);

type SettingsLite = { emailOptOut?: boolean; whatsappVerified?: boolean; pushEnabled?: boolean } | null;

type Dispatch = "sent" | "skipped_deduped" | "skipped_optout" | "skipped_admin" | "skipped_test" | "failed";

async function dispatch(
  user: { id: string; email: string; settings: SettingsLite; isTestUser?: boolean },
  emailKey: string,
  send: () => Promise<string | null>,
  // Sufixo opcional p/ permitir reenvio por ciclo (ex.: pré-renovação mensal).
  // Sem sufixo, o dedup é por-usuário-por-estágio (1 envio na vida do usuário).
  dedupeScope?: string,
): Promise<Dispatch> {
  if (user.isTestUser) return "skipped_test";
  if (isAdmin(user.email)) return "skipped_admin";
  if (user.settings?.emailOptOut) return "skipped_optout";

  const dedupeKey = `${emailKey}_${dedupeScope ? `${dedupeScope}_` : ""}${user.id}`;
  const already = await prisma.notificationLog.findUnique({ where: { dedupeKey } });
  if (already) return "skipped_deduped";

  let resendId: string | null = null;
  try {
    resendId = await send();
  } catch (err) {
    console.error(`[cron/trial-lifecycle] send ${emailKey} → ${user.email}:`, err);
    return "failed";
  }
  if (!resendId) {
    console.error(`[cron/trial-lifecycle] Resend sem id p/ ${emailKey} → ${user.email}`);
    return "failed";
  }

  // Dedup + medição (só após sucesso).
  await prisma.notificationLog.create({
    data: {
      userId: user.id,
      category: emailKey,
      title: emailKey,
      body: "lifecycle email",
      dedupeKey,
      status: "sent",
      sentAt: new Date(),
    },
  });
  await prisma.emailEvent
    .create({ data: { userId: user.id, email: user.email, emailKey, externalId: resendId, kind: "sent" } })
    .catch(() => {});
  return "sent";
}

// Atividade no trial p/ recap/segmentação (consultado só quando o estágio precisa).
async function trialActivity(userId: string, since: Date) {
  const [completions, days] = await Promise.all([
    prisma.completion.count({ where: { userId, createdAt: { gte: since } } }),
    prisma.completion.groupBy({ by: ["date"], where: { userId, createdAt: { gte: since } } }),
  ]);
  return { completions, activeDays: days.length };
}

async function hasReactivationChannel(userId: string, settings: SettingsLite): Promise<boolean> {
  if (settings?.whatsappVerified) return true;
  const tokens = await prisma.deviceToken.count({ where: { userId } });
  return tokens > 0;
}

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const now = Date.now();
  const counts: Record<string, number> = {};
  const bump = (k: Dispatch | string) => (counts[k] = (counts[k] || 0) + 1);

  const settingsSelect = { select: { emailOptOut: true, whatsappVerified: true, pushEnabled: true } } as const;

  // ── BLOCO A/B — TRIAL ────────────────────────────────────────────
  const trialUsers = await prisma.user.findMany({
    where: { planStatus: "trialing", trialEnd: { not: null } },
    select: {
      id: true, name: true, email: true, locale: true, lastSeenAt: true,
      trialEnd: true, isTestUser: true, settings: settingsSelect,
    },
  });

  for (const u of trialUsers) {
    try {
      const trialEnd = u.trialEnd!;
      const trialStart = new Date(trialEnd.getTime() - TRIAL_DAYS * DAY_MS);
      const daysSinceStart = floorDays(now, trialStart);
      const daysLeft = Math.floor((trialEnd.getTime() - now) / DAY_MS);
      const dormant = !u.lastSeenAt || now - u.lastSeenAt.getTime() > DORMANT_MS;

      // Escolhe o estágio mais avançado aplicável; o dedup impede reenvio dos anteriores.
      let stage: "d1" | "d3" | "d5" | "d6" | null = null;
      if (daysLeft <= 1 && daysSinceStart >= 5) stage = "d6";
      else if (daysSinceStart >= 5) stage = "d5";
      else if (daysSinceStart >= 3) stage = "d3";
      else if (daysSinceStart >= 1) stage = "d1";
      if (!stage) {
        bump("skipped_too_early");
        continue;
      }

      let r: Dispatch;
      if (stage === "d1") {
        r = await dispatch(u, "lc_trial_d1", () =>
          sendTrialDay1Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name, dormant }),
        );
      } else if (stage === "d3") {
        const hasChannel = await hasReactivationChannel(u.id, u.settings);
        r = await dispatch(u, "lc_trial_d3", () =>
          sendTrialDay3Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name, dormant, hasChannel }),
        );
      } else if (stage === "d5") {
        const act = await trialActivity(u.id, trialStart);
        r = await dispatch(u, "lc_trial_d5", () =>
          sendTrialDay5Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name, ...act }),
        );
      } else {
        const act = await trialActivity(u.id, trialStart);
        r = await dispatch(u, "lc_trial_d6", () =>
          sendTrialDay6Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name, engaged: act.completions > 0 || act.activeDays >= 2 }),
        );
      }
      bump(r);
    } catch (err) {
      console.error(`[cron/trial-lifecycle] trial user ${u.id}:`, err);
      bump("failed");
    }
  }

  // ── BLOCO C — 1º MÊS PAGO + PRÉ-RENOVAÇÃO ────────────────────────
  const activeUsers = await prisma.user.findMany({
    where: { planStatus: "active" },
    select: {
      id: true, name: true, email: true, locale: true, plan: true,
      trialEnd: true, planExpiresAt: true, isTestUser: true, settings: settingsSelect,
    },
  });

  for (const u of activeUsers) {
    try {
      const daysUntilExpiry = u.planExpiresAt ? Math.floor((u.planExpiresAt.getTime() - now) / DAY_MS) : null;
      // Pré-renovação tem prioridade (janela curta); senão, follow-ups do 1º mês (só ex-trial).
      let r: Dispatch | null = null;
      if (daysUntilExpiry !== null && daysUntilExpiry >= 2 && daysUntilExpiry <= 4) {
        // Escopo por mês de expiração → reenvia a cada ciclo de renovação.
        const cycle = u.planExpiresAt!.toISOString().slice(0, 7);
        r = await dispatch(
          u,
          "lc_renew_pre",
          () => sendRenewalPreEmail(u.email, { locale: u.locale, userId: u.id, firstName: u.name, offerAnnual: u.plan === "monthly" }),
          cycle,
        );
      } else if (u.trialEnd) {
        const daysSinceConv = floorDays(now, u.trialEnd);
        if (daysSinceConv >= 14 && daysSinceConv <= 16) {
          r = await dispatch(u, "lc_paid_d14", () =>
            sendPaidDay14Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name }),
          );
        } else if (daysSinceConv >= 2 && daysSinceConv <= 4) {
          r = await dispatch(u, "lc_paid_d2", () =>
            sendPaidDay2Email(u.email, { locale: u.locale, userId: u.id, firstName: u.name }),
          );
        }
      }
      if (r) bump(r);
      else bump("skipped_no_stage");
    } catch (err) {
      console.error(`[cron/trial-lifecycle] active user ${u.id}:`, err);
      bump("failed");
    }
  }

  // ── BLOCO D — WIN-BACK (e-mail; complementa o winback-push) ──────
  const churnWindowStart = new Date(now - 3 * DAY_MS);
  const churnWindowEnd = new Date(now - 1 * DAY_MS);
  const churnedUsers = await prisma.user.findMany({
    where: {
      planStatus: { in: ["canceled", "expired"] },
      planExpiresAt: { gte: churnWindowStart, lte: churnWindowEnd },
    },
    select: { id: true, name: true, email: true, locale: true, isTestUser: true, settings: settingsSelect },
  });

  for (const u of churnedUsers) {
    try {
      const r = await dispatch(u, "lc_winback", () =>
        sendWinbackEmail(u.email, { locale: u.locale, userId: u.id, firstName: u.name }),
      );
      bump(r);
    } catch (err) {
      console.error(`[cron/trial-lifecycle] churned user ${u.id}:`, err);
      bump("failed");
    }
  }

  return NextResponse.json({
    ok: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    scanned: { trial: trialUsers.length, active: activeUsers.length, churned: churnedUsers.length },
    counts,
  });
}

export const GET = handle;
export const POST = handle;
