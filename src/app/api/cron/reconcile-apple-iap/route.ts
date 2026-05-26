/**
 * GET/POST /api/cron/reconcile-apple-iap
 *
 * Detecta drift entre o estado IAP persistido em User e o que a Apple
 * Subscription Status API reporta. Cobre o cenário de webhook ASN v2 perdido
 * (Apple retira da fila após 2xx, mas pode haver janelas de falha intermitente
 * onde nosso 5xx coincidiu com timeout — perdemos a notificação).
 *
 * Estratégia:
 *  1. Seleciona users com `iapPlanExpiresAt` <= now + LOOKAHEAD (prestes a
 *     expirar ou já expirado) cuja última notificação é "velha" — ou seja,
 *     se Apple renovou/cancelou, deveríamos ter recebido webhook recente.
 *  2. Pra cada um, chama `getSubscriptionStatuses(originalTxId)`.
 *  3. Decodifica `signedTransactionInfo` + `signedRenewalInfo` (JWS).
 *  4. Compara o estado canônico Apple com o persistido. Se diverge, atualiza
 *     o User e cria entry em PlanChangeLog com `source="iap_cron"`,
 *     `divergenceDetected=true` e `divergenceDetails` com o diff.
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 * Recomendado: rodar a cada 1h via cron externo (host crontab).
 */

import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { iapEnabled } from "@/lib/feature-flags";
import {
  getSubscriptionStatuses,
  isAppleApiConfigured,
  IapApiNotConfiguredError,
  IapApiRequestError,
} from "@/lib/iap/apple-server-api";
import {
  verifyAppleTransaction,
  verifyAppleRenewalInfo,
  UntrustedAppleJwsError,
  MalformedAppleJwsError,
} from "@/lib/iap/apple-jws";
import { productIdToPlan } from "@/lib/iap/products";
import type { Prisma } from "@prisma/client";
import {
  logPlanChange,
  IAP_SNAPSHOT_SELECT,
  type IapStateSnapshot,
} from "@/lib/plan/plan-change-log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Quão à frente olhamos pra capturar receipts em vias de expirar.
const LOOKAHEAD_MS = 24 * 60 * 60 * 1000; // 24h
// "Velho" = sem notificação nas últimas N horas. Apple normalmente envia
// EXPIRED/DID_RENEW imediatamente após o expiresDate; folga gerosa.
const STALE_NOTIFICATION_MS = 6 * 60 * 60 * 1000; // 6h
// Limite por execução pra não saturar Apple API nem o cron worker.
const MAX_USERS_PER_RUN = 50;

// Mapeia o status numérico do endpoint Subscription Status pro nosso enum
// textual (mesmas labels usadas em notification-handler).
function appleStatusToPlanStatus(status: 1 | 2 | 3 | 4 | 5): string {
  switch (status) {
    case 1:
      return "active";
    case 2:
      return "expired";
    case 3:
      return "in_billing_retry";
    case 4:
      return "in_grace";
    case 5:
      return "revoked";
  }
}

interface ReconcileResult {
  userId: string;
  outcome:
    | "in_sync"
    | "reconciled"
    | "apple_not_found"
    | "apple_error"
    | "jws_error"
    | "no_subscription_in_apple";
  divergence?: Record<string, { before: unknown; after: unknown }>;
  error?: string;
}

async function reconcileOne(params: {
  userId: string;
  originalTransactionId: string;
  before: IapStateSnapshot;
  now: Date;
}): Promise<ReconcileResult> {
  const { userId, originalTransactionId, before, now } = params;

  let statuses;
  try {
    statuses = await getSubscriptionStatuses(originalTransactionId);
  } catch (err) {
    if (err instanceof IapApiRequestError && err.status === 404) {
      return { userId, outcome: "apple_not_found" };
    }
    return {
      userId,
      outcome: "apple_error",
      error: err instanceof Error ? err.message : String(err),
    };
  }

  // Procura a transação que casa com nosso originalTxId.
  let matched: {
    appleStatus: 1 | 2 | 3 | 4 | 5;
    signedTransactionInfo: string;
    signedRenewalInfo: string;
  } | null = null;
  for (const group of statuses.data) {
    for (const tx of group.lastTransactions) {
      if (tx.originalTransactionId === originalTransactionId) {
        matched = {
          appleStatus: tx.status,
          signedTransactionInfo: tx.signedTransactionInfo,
          signedRenewalInfo: tx.signedRenewalInfo,
        };
        break;
      }
    }
    if (matched) break;
  }

  if (!matched) {
    return { userId, outcome: "no_subscription_in_apple" };
  }

  let txInfo, renewalInfo;
  try {
    txInfo = await verifyAppleTransaction(matched.signedTransactionInfo);
    renewalInfo = await verifyAppleRenewalInfo(matched.signedRenewalInfo);
  } catch (err) {
    if (err instanceof UntrustedAppleJwsError || err instanceof MalformedAppleJwsError) {
      return { userId, outcome: "jws_error", error: err.name };
    }
    return {
      userId,
      outcome: "jws_error",
      error: err instanceof Error ? err.message : String(err),
    };
  }

  const appleStatusText = appleStatusToPlanStatus(matched.appleStatus);
  const appleExpiresAt = txInfo.expiresDate ? new Date(txInfo.expiresDate) : null;
  const applePlan = productIdToPlan(txInfo.productId);

  const after: IapStateSnapshot = {
    iapPlan: applePlan,
    iapPlanStatus: appleStatusText,
    iapPlanExpiresAt: appleExpiresAt,
    iapOriginalTransactionId: txInfo.originalTransactionId,
  };

  // Calcula divergência campo-a-campo. Mesmo critério do logPlanChange,
  // mas devolvemos o detalhe estruturado pra divergenceDetails.
  const divergence: Record<string, { before: unknown; after: unknown }> = {};
  if (before.iapPlan !== after.iapPlan) {
    divergence.iapPlan = { before: before.iapPlan, after: after.iapPlan };
  }
  if (before.iapPlanStatus !== after.iapPlanStatus) {
    divergence.iapPlanStatus = {
      before: before.iapPlanStatus,
      after: after.iapPlanStatus,
    };
  }
  if (before.iapPlanExpiresAt?.getTime() !== after.iapPlanExpiresAt?.getTime()) {
    divergence.iapPlanExpiresAt = {
      before: before.iapPlanExpiresAt?.toISOString() ?? null,
      after: after.iapPlanExpiresAt?.toISOString() ?? null,
    };
  }

  const diverged = Object.keys(divergence).length > 0;
  if (!diverged) {
    // Mesmo sem drift, marcamos `iapLastNotificationAt` pra não re-selecionar
    // este user na próxima execução do cron (evita poll infinito da Apple).
    await prisma.user.update({
      where: { id: userId },
      data: { iapLastNotificationAt: now },
    });
    return { userId, outcome: "in_sync" };
  }

  // Aplica reconciliação + entry de log atomicamente.
  await prisma.$transaction(async (txDb) => {
    await txDb.user.update({
      where: { id: userId },
      data: {
        iapPlan: applePlan,
        iapPlanStatus: appleStatusText,
        iapPlanExpiresAt: appleExpiresAt,
        iapProductId: txInfo.productId,
        iapTransactionId: txInfo.transactionId,
        iapOriginalTransactionId: txInfo.originalTransactionId,
        iapAutoRenewStatus: renewalInfo.autoRenewStatus === 1,
        iapLastNotificationAt: now,
      },
    });
    await logPlanChange(
      {
        userId,
        source: "iap_cron",
        before,
        after,
        divergenceDetected: true,
        divergenceDetails: divergence as Prisma.InputJsonValue,
      },
      txDb
    );
  });

  return { userId, outcome: "reconciled", divergence };
}

async function handle(request: NextRequest) {
  const auth = request.headers.get("authorization") || "";
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }
  if (auth !== `Bearer ${expected}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!iapEnabled()) {
    return NextResponse.json(
      { ok: true, skipped: "IAP disabled" },
      { status: 200 }
    );
  }

  if (!isAppleApiConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Apple Server API not configured" },
      { status: 500 }
    );
  }

  const startedAt = new Date();
  const now = startedAt;
  const expiringThreshold = new Date(now.getTime() + LOOKAHEAD_MS);
  const staleThreshold = new Date(now.getTime() - STALE_NOTIFICATION_MS);

  const candidates = await prisma.user.findMany({
    where: {
      iapOriginalTransactionId: { not: null },
      iapPlanExpiresAt: { lte: expiringThreshold },
      OR: [
        { iapLastNotificationAt: null },
        { iapLastNotificationAt: { lte: staleThreshold } },
      ],
    },
    select: {
      id: true,
      ...IAP_SNAPSHOT_SELECT,
    },
    take: MAX_USERS_PER_RUN,
    orderBy: { iapPlanExpiresAt: "asc" },
  });

  const results: ReconcileResult[] = [];
  for (const user of candidates) {
    if (!user.iapOriginalTransactionId) continue;
    const before: IapStateSnapshot = {
      iapPlan: user.iapPlan,
      iapPlanStatus: user.iapPlanStatus,
      iapPlanExpiresAt: user.iapPlanExpiresAt,
      iapOriginalTransactionId: user.iapOriginalTransactionId,
    };
    try {
      const result = await reconcileOne({
        userId: user.id,
        originalTransactionId: user.iapOriginalTransactionId,
        before,
        now,
      });
      results.push(result);
    } catch (err) {
      if (err instanceof IapApiNotConfiguredError) {
        // Config sumiu mid-run — aborta o loop.
        results.push({
          userId: user.id,
          outcome: "apple_error",
          error: err.message,
        });
        break;
      }
      console.error(
        `[cron/reconcile-apple-iap] user=${user.id} unexpected_error err=${
          err instanceof Error ? err.message : String(err)
        }`
      );
      results.push({
        userId: user.id,
        outcome: "apple_error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const summary = {
    in_sync: 0,
    reconciled: 0,
    apple_not_found: 0,
    apple_error: 0,
    jws_error: 0,
    no_subscription_in_apple: 0,
  };
  for (const r of results) summary[r.outcome]++;

  const reconciliations = results
    .filter((r) => r.outcome === "reconciled")
    .map((r) => ({ userId: r.userId, divergence: r.divergence }));

  console.log(
    `[cron/reconcile-apple-iap] scanned=${candidates.length} in_sync=${summary.in_sync} reconciled=${summary.reconciled} apple_not_found=${summary.apple_not_found} jws_error=${summary.jws_error} apple_error=${summary.apple_error}`
  );

  return NextResponse.json({
    ok: true,
    startedAt: startedAt.toISOString(),
    finishedAt: new Date().toISOString(),
    scanned: candidates.length,
    summary,
    reconciliations,
  });
}

export const GET = handle;
export const POST = handle;
