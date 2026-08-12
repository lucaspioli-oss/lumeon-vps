/**
 * Helper que reconcilia estado Stripe ⊕ Apple IAP em um único `EffectivePlan`.
 *
 * Função pura, sem efeitos colaterais. Recebe o subset de `User` necessário
 * (ver `EffectivePlanInput`) e devolve qual fonte de plano é "vencedora" agora.
 *
 * Regras (resumo):
 *  - Stripe ativo  = planStatus ∈ {active, trialing} ∧ planExpiresAt futuro (data OBRIGATÓRIA)
 *  - IAP ativo     = iapPlanStatus ∈ {active, in_grace, in_billing_retry} com a janela de tempo correspondente válida
 *                    ∧ iapEnvironment compatível com o ambiente do servidor
 *  - Ambos ativos  → escolhe o que vence mais tarde
 *  - Algum expirou → mapeia para status terminal (expired/refunded/canceled)
 *  - Tudo nulo     → source: "none"
 *
 * ⚠️ `planExpiresAt` nulo NÃO concede acesso (mudança de 07/08/2026). Antes,
 * `planStatus="active"` sem data valia como acesso vitalício — qualquer UPDATE
 * que esquecesse a data criava um acesso eterno invisível (auditoria encontrou 6).
 * Cortesias e contas internas passaram a carregar data explícita; para acesso
 * sem prazo definido use `LIFETIME_EXPIRES_AT`, que é auditável numa query.
 */

/**
 * Data convencionada para acesso concedido manualmente sem prazo (contas
 * internas, review da Apple, cortesias vitalícias). Explícita de propósito:
 * `WHERE planExpiresAt = '2099-12-31'` lista todos num só lugar.
 */
export const LIFETIME_EXPIRES_AT = new Date("2099-12-31T00:00:00.000Z");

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
  /**
   * "Sandbox" | "Production". Opcional para compatibilidade com chamadores
   * antigos; quando ausente, assume Production (mesmo comportamento de antes).
   */
  iapEnvironment?: string | null;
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
  // Data obrigatória: sem ela não há como saber até quando o acesso vale, e
  // "para sempre" nunca é a resposta certa para uma assinatura.
  if (!input.planExpiresAt) return false;
  if (input.planExpiresAt <= now) return false;
  return true;
}

/**
 * Um recibo de Sandbox nunca representa dinheiro real. O servidor de produção
 * ignora esses recibos; só um servidor explicitamente configurado como sandbox
 * (APPLE_IAP_ENVIRONMENT=sandbox) os aceita, para dev/QA continuarem testando.
 */
function isIapEnvironmentAccepted(iapEnvironment: string | null | undefined): boolean {
  if (iapEnvironment !== "Sandbox") return true;
  return (process.env.APPLE_IAP_ENVIRONMENT || "production").toLowerCase() === "sandbox";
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
  if (!isIapEnvironmentAccepted(input.iapEnvironment)) return false;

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
    // Chegar aqui com planStatus active/trialing significa que isStripeActive()
    // reprovou — data vencida ou ausente. Em ambos os casos o status externo é
    // "expired": propagar "active" aqui reabriria o acesso que acabou de ser negado.
    const rawStatus = input.planStatus;
    const status: EffectivePlanStatus =
      !rawStatus || STRIPE_ACTIVE_STATUSES.has(rawStatus)
        ? "expired"
        : (rawStatus as EffectivePlanStatus);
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
