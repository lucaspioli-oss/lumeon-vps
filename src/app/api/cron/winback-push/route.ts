import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { createNotification } from "@/lib/in-app-notifications";
import { isAdmin } from "@/lib/admin";
import { getEffectivePlan, isPlanActive, type EffectivePlanInput } from "@/lib/plan/effective-plan";

/**
 * GET/POST /api/cron/winback-push
 *
 * Win-back D+1 pós-churn (freemium/trial). Dispara 1 push (+ registro in-app, via
 * `createNotification` — que respeita Settings.pushEnabled) para usuários cujo
 * acesso premium EFETIVO terminou entre 24h e 48h atrás.
 *
 * Quem entra:
 *  - `getEffectivePlan(user)` ∈ {canceled, expired} — churn "limpo".
 *  - perda de acesso (expiresAt vencedor do getEffectivePlan) na janela [24h, 48h] atrás.
 *
 * Quem fica de fora:
 *  - refunded / disputed (atrito/fraude) e past_due (Apple/Stripe ainda tentando cobrar).
 *  - admins (identificados por ADMIN_EMAILS via `isAdmin(email)`, NÃO por coluna).
 *  - quem já reconverteu (`isPlanActive` → active/trialing por qualquer fonte).
 *  - quem já recebeu win-back nas últimas 48h (idempotência por InAppNotification.type,
 *    sem schema novo) — evita duplicar quando o cron roda 2x/dia e ainda permite
 *    re-win-back num churn FUTURO (>48h depois).
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Agendamento: crontab do SO na VPS (NÃO há vercel.json). Ativação é operação do
 * @devops. Sugestão (2x/dia p/ tolerar 1 execução falha; o dedup garante 1 envio):
 *   0 12,21 * * * curl -fsS --max-time 120 -H "Authorization: Bearer $CRON_SECRET" \
 *     https://lumeonapp.com/api/cron/winback-push >> /var/log/lumeon-winback.log 2>&1
 *
 * NOTA deep link: `actionUrl` "/assinatura?source=winback_push" é compartilhado entre o push
 * (canal primário = app Flutter p/ usuário de IAP) e o registro InAppNotification (sino do app
 * E sino web). Usamos a rota canônica da WEB (/assinatura) porque o app Flutter já traduz via
 * `mapWebActionUrl` (/assinatura?source=... → /paywall?source=..., preservando o `source` p/ o
 * funil de analytics). Assim o clique resolve nos 3 pontos: push tap, sino do app e sino web.
 */

const HOUR_MS = 60 * 60 * 1000;
const WINDOW_OLD_MS = 48 * HOUR_MS; // expirou antes disso → tarde demais
const WINDOW_RECENT_MS = 24 * HOUR_MS; // expirou depois disso → cedo demais
const DEDUPE_WINDOW_MS = 48 * HOUR_MS;
const WINBACK_TYPE = "winback";

// Status terminais elegíveis a win-back. getEffectivePlan já joga past_due/in_billing_retry
// para "active" (enquanto há grace) ou "expired" (quando a cobrança falhou de vez); aqui
// barramos explicitamente refunded/disputed.
const ELIGIBLE_STATUSES = new Set(["canceled", "expired"]);

/** Pura: a perda de acesso efetiva cai na janela D+1 [24h, 48h] atrás? */
export function isWithinWinbackWindow(expiresAt: Date | null, now: number): boolean {
  if (!expiresAt) return false;
  const t = expiresAt.getTime();
  return t >= now - WINDOW_OLD_MS && t <= now - WINDOW_RECENT_MS;
}

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const now = Date.now();
  const windowStart = new Date(now - WINDOW_OLD_MS);
  const windowEnd = new Date(now - WINDOW_RECENT_MS);
  const dedupeSince = new Date(now - DEDUPE_WINDOW_MS);

  // Pré-seleção barata: qualquer um dos 3 carimbos de expiração caindo na janela.
  // A query crua não reconcilia Stripe ⊕ IAP — o filtro fino (getEffectivePlan) decide depois.
  const candidates = await prisma.user.findMany({
    where: {
      OR: [
        { planExpiresAt: { gte: windowStart, lte: windowEnd } },
        { iapPlanExpiresAt: { gte: windowStart, lte: windowEnd } },
        { iapGracePeriodExpiresAt: { gte: windowStart, lte: windowEnd } },
      ],
    },
    select: {
      id: true,
      name: true,
      email: true,
      plan: true,
      planStatus: true,
      planExpiresAt: true,
      iapPlan: true,
      iapPlanStatus: true,
      iapPlanExpiresAt: true,
      iapGracePeriodExpiresAt: true,
      iapEnvironment: true,
    },
  });

  // Quem já recebeu win-back nas últimas 48h — pular (idempotência sem schema novo;
  // usa o índice [userId, createdAt] de InAppNotification).
  const recentWinbacks = candidates.length
    ? await prisma.inAppNotification.findMany({
        where: {
          userId: { in: candidates.map((u) => u.id) },
          type: WINBACK_TYPE,
          createdAt: { gte: dedupeSince },
        },
        select: { userId: true },
      })
    : [];
  const alreadyNudged = new Set(recentWinbacks.map((n) => n.userId));

  type SkipReason =
    | "sent"
    | "skipped_deduped"
    | "skipped_admin"
    | "skipped_active"
    | "skipped_status"
    | "skipped_out_of_window"
    | "failed";
  const results: Array<{ userId: string; status: SkipReason; detail?: string }> = [];

  for (const user of candidates) {
    try {
      if (alreadyNudged.has(user.id)) {
        results.push({ userId: user.id, status: "skipped_deduped" });
        continue;
      }
      if (isAdmin(user.email)) {
        results.push({ userId: user.id, status: "skipped_admin" });
        continue;
      }

      const input: EffectivePlanInput = {
        plan: user.plan,
        planStatus: user.planStatus,
        planExpiresAt: user.planExpiresAt,
        iapPlan: user.iapPlan,
        iapPlanStatus: user.iapPlanStatus,
        iapPlanExpiresAt: user.iapPlanExpiresAt,
        iapGracePeriodExpiresAt: user.iapGracePeriodExpiresAt,
        iapEnvironment: user.iapEnvironment,
      };
      const effective = getEffectivePlan(input);

      // Já reconverteu (active/trialing por qualquer fonte) → não incomodar.
      if (isPlanActive(effective)) {
        results.push({ userId: user.id, status: "skipped_active" });
        continue;
      }
      // Só churn "limpo": canceled/expired.
      if (!effective.status || !ELIGIBLE_STATUSES.has(effective.status)) {
        results.push({ userId: user.id, status: "skipped_status", detail: effective.status ?? "null" });
        continue;
      }
      // A perda de acesso EFETIVA (expiresAt vencedor) precisa estar na janela D+1.
      // Cobre o caso de a pré-seleção casar por um carimbo que não é o "vencedor".
      if (!isWithinWinbackWindow(effective.expiresAt, now)) {
        results.push({ userId: user.id, status: "skipped_out_of_window" });
        continue;
      }

      const firstName = (user.name || "").split(" ")[0] || "Ei";
      await createNotification({
        userId: user.id,
        type: WINBACK_TYPE,
        title: "Seus hábitos sentem sua falta 💜",
        body: `${firstName}, é a Lu 👋 Seu acesso premium acabou, mas seu progresso continua guardadinho aqui. Bora retomar de onde você parou?`,
        actionUrl: "/assinatura?source=winback_push",
        metadata: { category: "winback_push", source: "winback_push" },
      });

      results.push({ userId: user.id, status: "sent" });
    } catch (err) {
      const detail = err instanceof Error ? err.message : "unknown";
      console.error(`[cron/winback-push] user ${user.id}:`, detail);
      results.push({ userId: user.id, status: "failed", detail });
    }
  }

  const sent = results.filter((r) => r.status === "sent").length;
  return NextResponse.json({
    ok: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    scanned: candidates.length,
    sent,
    results,
  });
}

export const GET = handle;
export const POST = handle;
