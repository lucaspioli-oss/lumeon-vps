/**
 * POST /api/iap/notifications
 *
 * Webhook público chamado pela Apple (App Store Server Notifications V2).
 * Sem auth de cookie/Bearer — segurança vem da assinatura JWS.
 *
 * Idempotência: `IapNotification.notificationUUID @unique` + try/catch P2002.
 * Atomicidade: notificação + atualização do User em uma única `prisma.$transaction`.
 *
 * Sempre responde 200 quando o evento foi gravado (mesmo com parsing parcial),
 * porque a Apple só retira da fila com 2xx. 503 apenas com feature flag off;
 * 500 só em falha de DB que justifica retry.
 */

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { iapEnabled } from "@/lib/feature-flags";
import {
  verifyAppleNotification,
  verifyAppleTransaction,
  verifyAppleRenewalInfo,
  UntrustedAppleJwsError,
  MalformedAppleJwsError,
} from "@/lib/iap/apple-jws";
import { resolveNotification } from "@/lib/iap/notification-handler";
import type {
  JWSTransactionDecodedPayload,
  JWSRenewalInfoDecodedPayload,
} from "@/lib/iap/notification-types";
import {
  logPlanChange,
  IAP_SNAPSHOT_SELECT,
  type IapStateSnapshot,
} from "@/lib/plan/plan-change-log";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Sentinel que aborta a transaction sem ser logado como erro 500.
class DedupSentinel extends Error {
  constructor() {
    super("notification_already_processed");
    this.name = "DedupSentinel";
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  if (!iapEnabled()) {
    // Apple retenta com backoff exponencial (até 3 dias). Quando a flag
    // for ligada, eventos pendentes voltam.
    return NextResponse.json(
      { error: "IAP disabled", code: "IAP_DISABLED" },
      { status: 503 }
    );
  }

  // ---------- Parse body ----------
  let signedPayload: string;
  try {
    const json = (await request.json()) as { signedPayload?: unknown };
    if (typeof json?.signedPayload !== "string" || !json.signedPayload) {
      return NextResponse.json({ error: "bad_request" }, { status: 400 });
    }
    signedPayload = json.signedPayload;
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  // ---------- Verificação JWS ----------
  let envelope: Awaited<ReturnType<typeof verifyAppleNotification>>;
  try {
    envelope = await verifyAppleNotification(signedPayload);
  } catch (err) {
    if (err instanceof UntrustedAppleJwsError || err instanceof MalformedAppleJwsError) {
      console.error(
        `[iap-webhook] jws_invalid reason=${err.name} msg=${err.message}`
      );
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    console.error(
      `[iap-webhook] jws_error err=${err instanceof Error ? err.message : String(err)}`
    );
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!envelope.notificationUUID) {
    console.error("[iap-webhook] envelope_missing_uuid");
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  // ---------- Decodifica JWS aninhados (transaction + renewal info) ----------
  let transaction: JWSTransactionDecodedPayload | undefined;
  let renewalInfo: JWSRenewalInfoDecodedPayload | undefined;
  const decodeErrors: string[] = [];

  if (envelope.data?.signedTransactionInfo) {
    try {
      transaction = await verifyAppleTransaction(envelope.data.signedTransactionInfo);
    } catch (err) {
      decodeErrors.push(
        `transaction:${err instanceof Error ? err.name : "unknown"}`
      );
    }
  }
  if (envelope.data?.signedRenewalInfo) {
    try {
      renewalInfo = await verifyAppleRenewalInfo(envelope.data.signedRenewalInfo);
    } catch (err) {
      decodeErrors.push(
        `renewalInfo:${err instanceof Error ? err.name : "unknown"}`
      );
    }
  }

  // ---------- Vincula ao User (appAccountToken → originalTransactionId) ----------
  const appAccountToken = transaction?.appAccountToken;
  const originalTransactionId = transaction?.originalTransactionId;

  let userId: string | null = null;

  if (appAccountToken && UUID_RE.test(appAccountToken)) {
    const found = await prisma.user.findUnique({
      where: { iapAppAccountToken: appAccountToken },
      select: { id: true },
    });
    if (found) userId = found.id;
  }

  if (!userId && originalTransactionId) {
    const found = await prisma.user.findUnique({
      where: { iapOriginalTransactionId: originalTransactionId },
      select: { id: true },
    });
    if (found) userId = found.id;
  }

  // Conflito: appAccountToken aponta pra um user, mas originalTransactionId já
  // está vinculado a outro. Preferimos o vínculo existente.
  if (userId && originalTransactionId) {
    const linked = await prisma.user.findUnique({
      where: { iapOriginalTransactionId: originalTransactionId },
      select: { id: true },
    });
    if (linked && linked.id !== userId) {
      console.error(
        `[iap-webhook] user_link_conflict candidate=${userId} existing=${linked.id} originalTransactionId=${originalTransactionId}`
      );
      decodeErrors.push("user_link_conflict");
      userId = linked.id;
    }
  }

  // ---------- Resolve transição ----------
  const resolved = resolveNotification({
    notificationType: envelope.notificationType,
    subtype: envelope.subtype,
    transaction,
    renewalInfo,
  });

  const processError = [
    ...decodeErrors,
    resolved.unhandledReason,
    !userId && transaction ? "no_user_match" : null,
  ]
    .filter(Boolean)
    .join("|") || null;

  // ---------- Persistência atômica ----------
  try {
    await prisma.$transaction(async (txDb) => {
      try {
        await txDb.iapNotification.create({
          data: {
            notificationUUID: envelope.notificationUUID,
            notificationType: envelope.notificationType,
            subtype: envelope.subtype ?? null,
            bundleId: envelope.data?.bundleId ?? null,
            environment: envelope.data?.environment ?? null,
            appAccountToken: appAccountToken ?? null,
            productId: transaction?.productId ?? null,
            originalTransactionId: originalTransactionId ?? null,
            transactionId: transaction?.transactionId ?? null,
            signedPayload,
            decodedPayload: envelope as unknown as Prisma.InputJsonValue,
            signedDate: envelope.signedDate ? new Date(envelope.signedDate) : null,
            processedAt: new Date(),
            processError,
            userId,
          },
        });
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          // Apple retentou — já processamos antes. Aborta a tx pra não
          // duplicar nem atualizar User.
          throw new DedupSentinel();
        }
        throw err;
      }

      if (userId && resolved.userUpdate) {
        // Snapshot pré-update — dentro da transaction pra evitar race com
        // outros writers (verify-receipt, cron).
        const beforeRow = await txDb.user.findUnique({
          where: { id: userId },
          select: IAP_SNAPSHOT_SELECT,
        });
        const updated = await txDb.user.update({
          where: { id: userId },
          data: resolved.userUpdate,
          select: IAP_SNAPSHOT_SELECT,
        });

        const before: IapStateSnapshot = {
          iapPlan: beforeRow?.iapPlan ?? null,
          iapPlanStatus: beforeRow?.iapPlanStatus ?? null,
          iapPlanExpiresAt: beforeRow?.iapPlanExpiresAt ?? null,
          iapOriginalTransactionId: beforeRow?.iapOriginalTransactionId ?? null,
        };
        const after: IapStateSnapshot = {
          iapPlan: updated.iapPlan,
          iapPlanStatus: updated.iapPlanStatus,
          iapPlanExpiresAt: updated.iapPlanExpiresAt,
          iapOriginalTransactionId: updated.iapOriginalTransactionId,
        };

        await logPlanChange(
          {
            userId,
            source: "iap_webhook",
            before,
            after,
            iapNotificationType: envelope.notificationType,
            iapNotificationUuid: envelope.notificationUUID,
          },
          txDb
        );
      }
    });
  } catch (err) {
    if (err instanceof DedupSentinel) {
      console.log(
        `[iap-webhook] dedup notificationUUID=${envelope.notificationUUID} type=${envelope.notificationType}`
      );
      return NextResponse.json({ ok: true, dedup: true });
    }
    console.error(
      `[iap-webhook] db_error notificationUUID=${envelope.notificationUUID} err=${err instanceof Error ? err.message : String(err)}`
    );
    // 500 → Apple retenta. Apropriado em DB indisponível.
    return NextResponse.json({ error: "internal" }, { status: 500 });
  }

  console.log(
    `[iap-webhook] ok notificationUUID=${envelope.notificationUUID} type=${envelope.notificationType} subtype=${envelope.subtype ?? "-"} originalTransactionId=${originalTransactionId ?? "-"} userId=${userId ?? "-"} processError=${processError ?? "-"}`
  );

  return NextResponse.json({ ok: true });
}
