/**
 * Helper centralizado para registrar mutações de plano IAP em `PlanChangeLog`.
 *
 * Os três callers — `/api/iap/verify-receipt`, `/api/iap/notifications`
 * (webhook ASN v2), `/api/cron/reconcile-apple-iap` — produzem entries com
 * shape consistente. Entry só é criada quando há diff real entre o estado
 * `before` e `after` (evita ruído de eventos no-op como REFUND_DECLINED).
 *
 * Idempotência (apenas webhook): quando `iapNotificationUuid` é informado,
 * a unique constraint no schema rejeita duplicatas — capturamos P2002 e
 * tratamos como sucesso silencioso. Apple pode retransmitir o mesmo webhook;
 * o caller já trata isso em `IapNotification`, mas duplicamos aqui pela
 * mesma razão (defesa em profundidade).
 */

import { Prisma, type PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "@/lib/db";

export type PlanChangeSource = "stripe" | "iap_webhook" | "iap_verify" | "iap_cron";

export interface IapStateSnapshot {
  iapPlan: string | null;
  iapPlanStatus: string | null;
  iapPlanExpiresAt: Date | null;
  iapOriginalTransactionId: string | null;
}

export interface LogPlanChangeInput {
  userId: string;
  source: Extract<PlanChangeSource, "iap_webhook" | "iap_verify" | "iap_cron">;
  before: IapStateSnapshot;
  after: IapStateSnapshot;

  /** Apple ASN v2 — preencher no webhook. */
  iapNotificationType?: string;
  /** Apple ASN v2 — preencher no webhook. Garante idempotência. */
  iapNotificationUuid?: string;

  /** Cron — true quando detectou drift webhook→Apple. */
  divergenceDetected?: boolean;
  /** Cron — JSON estruturado com {campo: {before, after}}. */
  divergenceDetails?: Prisma.InputJsonValue;
}

/**
 * Detecta se algo relevante mudou. Compara só os campos do snapshot — não
 * inclui timestamps secundários como iapLastNotificationAt (que mudam em
 * todo webhook, mesmo no-op).
 */
function hasDiff(before: IapStateSnapshot, after: IapStateSnapshot): boolean {
  return (
    before.iapPlan !== after.iapPlan ||
    before.iapPlanStatus !== after.iapPlanStatus ||
    before.iapPlanExpiresAt?.getTime() !== after.iapPlanExpiresAt?.getTime() ||
    before.iapOriginalTransactionId !== after.iapOriginalTransactionId
  );
}

function pickAction(input: LogPlanChangeInput): string {
  if (input.source === "iap_cron") return "iap_reconcile";
  const statusChanged = input.before.iapPlanStatus !== input.after.iapPlanStatus;
  return statusChanged ? "iap_status_change" : "iap_expires_change";
}

type DbClient = PrismaClient | Prisma.TransactionClient;

/**
 * Cria entry no PlanChangeLog. Retorna `false` quando não há diff (entry
 * suprimida intencionalmente) ou quando a constraint de idempotência
 * detectou duplicata; retorna `true` quando persistiu.
 *
 * Aceita opcionalmente uma `TransactionClient` — preferencial quando o
 * caller já está dentro de uma `prisma.$transaction`, pra manter
 * atomicidade entre o update do User e a entry do log.
 */
export async function logPlanChange(
  input: LogPlanChangeInput,
  db: DbClient = defaultPrisma
): Promise<boolean> {
  if (!hasDiff(input.before, input.after)) return false;

  try {
    await db.planChangeLog.create({
      data: {
        userId: input.userId,
        action: pickAction(input),
        source: input.source,
        fromPlan: input.before.iapPlan,
        toPlan: input.after.iapPlan,
        fromStatus: input.before.iapPlanStatus,
        toStatus: input.after.iapPlanStatus,
        expiresAtBefore: input.before.iapPlanExpiresAt,
        expiresAtAfter: input.after.iapPlanExpiresAt,
        iapOriginalTxId:
          input.after.iapOriginalTransactionId ??
          input.before.iapOriginalTransactionId,
        iapNotificationType: input.iapNotificationType,
        iapNotificationUuid: input.iapNotificationUuid,
        divergenceDetected: input.divergenceDetected ?? false,
        divergenceDetails: input.divergenceDetails,
      },
    });
    return true;
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002" &&
      input.iapNotificationUuid
    ) {
      // Duplicata do mesmo webhook — Apple retentou.
      return false;
    }
    throw err;
  }
}

/** Snapshot reutilizado pelos callers — select consistente. */
export const IAP_SNAPSHOT_SELECT = {
  iapPlan: true,
  iapPlanStatus: true,
  iapPlanExpiresAt: true,
  iapOriginalTransactionId: true,
} as const;
