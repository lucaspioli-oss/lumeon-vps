/**
 * Acesso de cortesia — contas liberadas manualmente (indicações, parceiros,
 * testes) por um período fixo, sem cartão e sem cobrança.
 *
 * Como é representado no User:
 *   plan          = "courtesy"
 *   planStatus    = "active"        → getEffectivePlan libera o gate
 *   planExpiresAt = fim da cortesia → passada a data, vira "expired" e o paywall
 *                                     entra (middleware no web, /api/me/access no app)
 *   isTestUser    = true            → fora das métricas de pagantes
 *   stripeSubId / iap* = null       → nunca conta como assinatura real
 *
 * Se a pessoa assinar de verdade, o webhook da Stripe sobrescreve plan/planStatus
 * e zera isTestUser — a partir daí ela é pagante normal.
 */

export const COURTESY_PLAN = "courtesy";
export const COURTESY_DAYS_DEFAULT = 30;

export type CourtesyUserFields = {
  plan: string | null;
  stripeSubId: string | null;
  iapPlanStatus: string | null;
};

/** Cortesia = plano marcado como tal e sem nenhuma assinatura real por trás. */
export function isCourtesyAccess(user: CourtesyUserFields): boolean {
  return user.plan === COURTESY_PLAN && !user.stripeSubId && !user.iapPlanStatus;
}
