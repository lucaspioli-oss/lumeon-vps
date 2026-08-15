import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { prisma } from "@/lib/db";
import { syncWearable } from "@/server/wearables/sync";
import { isWearableProvider } from "@/server/wearables/types";

/**
 * GET/POST /api/cron/wearables-reconcile[?days=3]
 *
 * Rede de segurança do webhook. Webhook perdido acontece — e buraco no histórico
 * corrompe correlação em silêncio, porque a série encolhe sem ninguém notar. Este
 * cron repuxa a janela recente de todas as integrações ativas; como a ingestão é
 * idempotente, reprocessar não duplica nada.
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Agendamento sugerido (crontab do root, em BRT):
 *   10 *&#47;6 * * *  → janela curta (days=3)
 *   40 4 * * *        → varredura profunda (days=14), 1×/dia
 */

/** Sincronizações simultâneas: o teto de rate limit do Polar escala com usuários. */
const CONCURRENCY = 3;

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = Number(new URL(request.url).searchParams.get("days") ?? 3);
  const days = Number.isFinite(raw) ? Math.min(60, Math.max(1, Math.trunc(raw))) : 3;

  const integrations = await prisma.wearableIntegration.findMany({
    where: { status: "active" },
    select: { userId: true, provider: true },
  });

  let signals = 0;
  let workouts = 0;
  let failed = 0;

  for (let i = 0; i < integrations.length; i += CONCURRENCY) {
    const batch = integrations.slice(i, i + CONCURRENCY);

    await Promise.all(
      batch.map(async ({ userId, provider }) => {
        if (!isWearableProvider(provider)) return;
        try {
          const result = await syncWearable(userId, provider, days);
          signals += result.signals;
          workouts += result.workouts;
        } catch (error) {
          failed++;
          console.error(`[wearables] reconcile ${provider}/${userId} falhou:`, error);
        }
      })
    );
  }

  return NextResponse.json({
    ok: true,
    days,
    integrations: integrations.length,
    signals,
    workouts,
    failed,
  });
}

export const GET = handle;
export const POST = handle;
