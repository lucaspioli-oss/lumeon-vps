/**
 * Helper que reconcilia estado Stripe ⊕ Apple IAP em um único `EffectivePlan`.
 *
 * Função pura, sem efeitos colaterais. Recebe o subset de `User` necessário
 * (ver `EffectivePlanInput`) e devolve qual fonte de plano é "vencedora" agora.
 *
 * Regras (resumo):
 *  - Stripe ativo  = planStatus ∈ {active, trialing} ∧ (planExpiresAt nulo ou futuro)
 *  - IAP ativo     = iapPlanStatus ∈ {active, in_grace, in_billing_retry} com a janela de tempo correspondente válida
 *  - Ambos ativos  → escolhe o que vence mais tarde
 *  - Algum expirou → mapeia para status terminal (expired/refunded/canceled)
 *  - Tudo nulo     → source: "none"
 */

export type EffectivePlanInput = {
  // Stripe
  plan: string | null;
  planStatus: string | null;
  planExpiresAt: Date | null;
  // IAP
  iapPlan: string | null;
  iapPlanStatus: string | null;
  iapPlanExpiresAt: Date | null;
  iapGracePeriodExpiresAt: Date | null;
};

export type EffectivePlanStatus =
  | "active"
  | "trialing"
  | "expired"
  | "canceled"
  | "refunded"
  | "past_due"
  | "disputed"
  | null;

export type EffectivePlanName = "monthly" | "quarterly" | "annual" | null;

export type EffectivePlanSource = "stripe" | "iap" | "none";

export interface EffectivePlan {
  status: EffectivePlanStatus;
  plan: EffectivePlanName;
  expiresAt: Date | null;
  source: EffectivePlanSource;
}

const STRIPE_ACTIVE_STATUSES = new Set(["active", "trialing"]);
const IAP_ACTIVE_STATUSES = new Set(["active", "in_grace", "in_billing_retry"]);

function normalizePlan(plan: string | null): EffectivePlanName {
  if (plan === "monthly" || plan === "quarterly" || plan === "annual") return plan;
  return null;
}

function iapPlanToEffective(iapPlan: string | null): EffectivePlanName {
  if (iapPlan === "monthly") return "monthly";
  if (iapPlan === "quarterly") return "quarterly";
  if (iapPlan === "annual") return "annual";
  return null;
}

function isStripeActive(input: EffectivePlanInput, now: Date): boolean {
  const status = input.planStatus;
  if (!status || !STRIPE_ACTIVE_STATUSES.has(status)) return false;
  if (input.planExpiresAt && input.planExpiresAt <= now) return false;
  return true;
}

/**
 * IAP é considerado ativo quando o status correspondente está dentro da janela:
 *  - "active"            → iapPlanExpiresAt > now
 *  - "in_grace"          → iapGracePeriodExpiresAt > now
 *  - "in_billing_retry"  → iapGracePeriodExpiresAt > now OU iapPlanExpiresAt > now
 */
function isIapActive(input: EffectivePlanInput, now: Date): boolean {
  const status = input.iapPlanStatus;
  if (!status || !IAP_ACTIVE_STATUSES.has(status)) return false;

  if (status === "active") {
    return !!(input.iapPlanExpiresAt && input.iapPlanExpiresAt > now);
  }
  if (status === "in_grace") {
    return !!(input.iapGracePeriodExpiresAt && input.iapGracePeriodExpiresAt > now);
  }
  // in_billing_retry
  if (input.iapGracePeriodExpiresAt && input.iapGracePeriodExpiresAt > now) return true;
  if (input.iapPlanExpiresAt && input.iapPlanExpiresAt > now) return true;
  return false;
}

function iapEffectiveExpiresAt(input: EffectivePlanInput): Date | null {
  // Se houve grace period, ele estende a expiração efetiva.
  return input.iapGracePeriodExpiresAt ?? input.iapPlanExpiresAt ?? null;
}

function maxDate(a: Date | null, b: Date | null): Date | null {
  if (!a) return b;
  if (!b) return a;
  return a.getTime() >= b.getTime() ? a : b;
}

/**
 * Mapeia um status terminal de IAP para o vocabulário externo.
 * - revoked  → canceled
 * - refunded → refunded
 * - expired  → expired
 * - resto    → expired (default seguro)
 */
function mapIapTerminalStatus(iapPlanStatus: string | null): EffectivePlanStatus {
  if (iapPlanStatus === "revoked") return "canceled";
  if (iapPlanStatus === "refunded") return "refunded";
  return "expired";
}

export function getEffectivePlan(input: EffectivePlanInput, nowOverride?: Date): EffectivePlan {
  const now = nowOverride ?? new Date();

  const stripeActive = isStripeActive(input, now);
  const iapActive = isIapActive(input, now);

  if (stripeActive && iapActive) {
    const stripeExp = input.planExpiresAt;
    const iapExp = iapEffectiveExpiresAt(input);
    const winner = maxDate(stripeExp, iapExp);
    const stripeWins = stripeExp != null && (!iapExp || stripeExp.getTime() >= iapExp.getTime());

    if (stripeWins) {
      return {
        status: input.planStatus === "trialing" ? "trialing" : "active",
        plan: normalizePlan(input.plan),
        expiresAt: stripeExp ?? null,
        source: "stripe",
      };
    }
    return {
      status: "active",
      plan: iapPlanToEffective(input.iapPlan),
      expiresAt: winner,
      source: "iap",
    };
  }

  if (stripeActive) {
    return {
      status: input.planStatus === "trialing" ? "trialing" : "active",
      plan: normalizePlan(input.plan),
      expiresAt: input.planExpiresAt,
      source: "stripe",
    };
  }

  if (iapActive) {
    // in_grace / in_billing_retry mapeiam para "active" externamente: o usuário
    // mantém acesso enquanto a Apple recupera a cobrança.
    return {
      status: "active",
      plan: iapPlanToEffective(input.iapPlan),
      expiresAt: iapEffectiveExpiresAt(input),
      source: "iap",
    };
  }

  // ----- Nenhum ativo: decidir status terminal pela fonte mais "fresca". -----
  const stripeHasState = input.planStatus != null || input.planExpiresAt != null;
  const iapHasState = input.iapPlanStatus != null || input.iapPlanExpiresAt != null;

  if (!stripeHasState && !iapHasState) {
    return { status: null, plan: null, expiresAt: null, source: "none" };
  }

  // Se Stripe é o único histórico, devolve sua expiração.
  if (stripeHasState && !iapHasState) {
    const status: EffectivePlanStatus =
      input.planExpiresAt && input.planExpiresAt <= now
        ? "expired"
        : ((input.planStatus as EffectivePlanStatus) ?? "expired");
    return {
      status,
      plan: normalizePlan(input.plan),
      expiresAt: input.planExpiresAt,
      source: "stripe",
    };
  }

  // Se IAP é o único histórico, devolve seu status terminal.
  if (iapHasState && !stripeHasState) {
    return {
      status: mapIapTerminalStatus(input.iapPlanStatus),
      plan: iapPlanToEffective(input.iapPlan),
      expiresAt: iapEffectiveExpiresAt(input),
      source: "iap",
    };
  }

  // Ambos têm estado mas nenhum está ativo: vence quem expirou mais tarde.
  const stripeExp = input.planExpiresAt;
  const iapExp = iapEffectiveExpiresAt(input);
  const stripeMoreRecent = stripeExp != null && (!iapExp || stripeExp.getTime() >= iapExp.getTime());

  if (stripeMoreRecent) {
    return {
      status: "expired",
      plan: normalizePlan(input.plan),
      expiresAt: stripeExp,
      source: "stripe",
    };
  }
  return {
    status: mapIapTerminalStatus(input.iapPlanStatus),
    plan: iapPlanToEffective(input.iapPlan),
    expiresAt: iapExp,
    source: "iap",
  };
}

export function isPlanActive(effective: EffectivePlan): boolean {
  return effective.status === "active" || effective.status === "trialing";
}
