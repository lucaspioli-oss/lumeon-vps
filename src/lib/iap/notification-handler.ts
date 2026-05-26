/**
 * State machine de App Store Server Notifications V2.
 *
 * Recebe (notificationType, subtype, transação decodificada, renewal info
 * decodificado) e devolve o `Prisma.UserUpdateInput` parcial que o webhook
 * deve aplicar. Função pura — sem efeitos colaterais; testável.
 *
 * Casos não-mapeados retornam `null` em `userUpdate`, sinalizando que o
 * webhook deve apenas gravar a `IapNotification` e prosseguir (sem mutar User).
 */

import type { Prisma } from "@prisma/client";
import { productIdToPlan } from "./products";
import type {
  AppleNotificationType,
  AppleSubtype,
  JWSTransactionDecodedPayload,
  JWSRenewalInfoDecodedPayload,
} from "./notification-types";

export interface NotificationContext {
  notificationType: AppleNotificationType;
  subtype?: AppleSubtype;
  transaction?: JWSTransactionDecodedPayload;
  renewalInfo?: JWSRenewalInfoDecodedPayload;
}

export interface ResolvedTransition {
  /** Atualização parcial a aplicar em User. `null` quando o evento é noop. */
  userUpdate: Prisma.UserUpdateInput | null;
  /** Razão textual quando o evento for ignorado (vai pro processError). */
  unhandledReason?: string;
}

function dateFromMs(ms: number | undefined | null): Date | null {
  if (ms == null) return null;
  return new Date(ms);
}

/** Atualizações comuns de identidade do plano (executadas em qualquer state mutation). */
function identityFromTransaction(
  tx: JWSTransactionDecodedPayload
): Prisma.UserUpdateInput {
  const update: Prisma.UserUpdateInput = {
    iapTransactionId: tx.transactionId,
    iapOriginalTransactionId: tx.originalTransactionId,
    iapProductId: tx.productId,
    iapEnvironment: tx.environment,
    iapLastNotificationAt: new Date(),
  };
  const plan = productIdToPlan(tx.productId);
  if (plan) update.iapPlan = plan;
  return update;
}

export function resolveNotification(ctx: NotificationContext): ResolvedTransition {
  const { notificationType, subtype, transaction: tx, renewalInfo: ri } = ctx;
  const now = new Date();

  switch (notificationType) {
    case "SUBSCRIBED": {
      if (!tx) return noop("missing_transaction_for_SUBSCRIBED");
      const expires = dateFromMs(tx.expiresDate);
      return {
        userUpdate: {
          ...identityFromTransaction(tx),
          iapPlanStatus: "active",
          iapPlanExpiresAt: expires,
          iapAutoRenewStatus: true,
          iapGracePeriodExpiresAt: null,
        },
      };
    }

    case "DID_RENEW": {
      if (!tx) return noop("missing_transaction_for_DID_RENEW");
      return {
        userUpdate: {
          ...identityFromTransaction(tx),
          iapPlanStatus: "active",
          iapPlanExpiresAt: dateFromMs(tx.expiresDate),
          iapGracePeriodExpiresAt: null,
        },
      };
    }

    case "DID_FAIL_TO_RENEW": {
      const update: Prisma.UserUpdateInput = {
        iapLastNotificationAt: now,
      };
      if (tx) Object.assign(update, identityFromTransaction(tx));
      if (subtype === "GRACE_PERIOD") {
        update.iapPlanStatus = "in_grace";
        update.iapGracePeriodExpiresAt = dateFromMs(ri?.gracePeriodExpiresDate);
      } else {
        update.iapPlanStatus = "in_billing_retry";
      }
      return { userUpdate: update };
    }

    case "EXPIRED": {
      const update: Prisma.UserUpdateInput = {
        iapPlanStatus: "expired",
        iapLastNotificationAt: now,
      };
      if (tx) {
        Object.assign(update, identityFromTransaction(tx));
        update.iapPlanExpiresAt = dateFromMs(tx.expiresDate) ?? now;
      }
      return { userUpdate: update };
    }

    case "GRACE_PERIOD_EXPIRED": {
      const update: Prisma.UserUpdateInput = {
        iapPlanStatus: "expired",
        iapGracePeriodExpiresAt: null,
        iapLastNotificationAt: now,
      };
      if (tx) Object.assign(update, identityFromTransaction(tx));
      return { userUpdate: update };
    }

    case "REFUND": {
      const update: Prisma.UserUpdateInput = {
        iapPlanStatus: "refunded",
        iapPlanExpiresAt: now,
        iapLastNotificationAt: now,
      };
      if (tx) Object.assign(update, identityFromTransaction(tx));
      return { userUpdate: update };
    }

    case "REFUND_DECLINED": {
      // Apple negou o refund — nada a mudar no estado, mas guardamos o
      // marker `iapLastNotificationAt`.
      return {
        userUpdate: {
          iapLastNotificationAt: now,
        },
      };
    }

    case "REFUND_REVERSED": {
      // Refund foi revertido (Apple corrigiu). Recalcula baseado em expiresDate.
      const update: Prisma.UserUpdateInput = {
        iapLastNotificationAt: now,
      };
      if (tx) {
        Object.assign(update, identityFromTransaction(tx));
        const expires = dateFromMs(tx.expiresDate);
        update.iapPlanExpiresAt = expires;
        update.iapPlanStatus = expires && expires > now ? "active" : "expired";
      }
      return { userUpdate: update };
    }

    case "REVOKE": {
      const update: Prisma.UserUpdateInput = {
        iapPlanStatus: "revoked",
        iapAutoRenewStatus: false,
        iapLastNotificationAt: now,
      };
      if (tx) Object.assign(update, identityFromTransaction(tx));
      return { userUpdate: update };
    }

    case "DID_CHANGE_RENEWAL_STATUS": {
      const update: Prisma.UserUpdateInput = {
        iapLastNotificationAt: now,
      };
      if (tx) Object.assign(update, identityFromTransaction(tx));
      if (subtype === "AUTO_RENEW_ENABLED") {
        update.iapAutoRenewStatus = true;
      } else if (subtype === "AUTO_RENEW_DISABLED") {
        update.iapAutoRenewStatus = false;
      } else if (ri) {
        update.iapAutoRenewStatus = ri.autoRenewStatus === 1;
      }
      return { userUpdate: update };
    }

    case "DID_CHANGE_RENEWAL_PREF": {
      // Usuário mudou o produto de renovação (ex: monthly → annual). Não
      // muda o expiresAt do ciclo atual; só atualiza identidade do plano.
      if (!tx) return noop("missing_transaction_for_DID_CHANGE_RENEWAL_PREF");
      return {
        userUpdate: {
          ...identityFromTransaction(tx),
        },
      };
    }

    case "PRICE_INCREASE": {
      // Apenas grava — sem mutação de estado.
      return {
        userUpdate: {
          iapLastNotificationAt: now,
        },
      };
    }

    case "RENEWAL_EXTENDED":
    case "RENEWAL_EXTENSION": {
      const update: Prisma.UserUpdateInput = {
        iapLastNotificationAt: now,
      };
      if (tx) {
        Object.assign(update, identityFromTransaction(tx));
        update.iapPlanExpiresAt = dateFromMs(tx.expiresDate);
      }
      return { userUpdate: update };
    }

    case "OFFER_REDEEMED": {
      // Customer redimiu uma oferta. signedTransactionInfo já vem com o
      // novo estado canônico (productId/expiresDate atualizado).
      if (!tx) return noop("missing_transaction_for_OFFER_REDEEMED");
      const expires = dateFromMs(tx.expiresDate);
      return {
        userUpdate: {
          ...identityFromTransaction(tx),
          iapPlanStatus: expires && expires > now ? "active" : "expired",
          iapPlanExpiresAt: expires,
        },
      };
    }

    case "CONSUMPTION_REQUEST":
    case "TEST": {
      // Apple pedindo dados de consumo (non-renewables) ou ping de teste do
      // App Store Connect. Nada a mudar no User.
      return { userUpdate: null };
    }

    default: {
      return noop(`unhandled_type:${notificationType}`);
    }
  }
}

function noop(reason: string): ResolvedTransition {
  return { userUpdate: null, unhandledReason: reason };
}
