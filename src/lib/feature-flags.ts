/**
 * Feature flags do app. Valores hard-coded são intencionais — quando uma
 * feature for re-habilitada basta mudar para `true` neste arquivo.
 *
 * Para flags que precisam variar por ambiente, exponha via env var (NEXT_PUBLIC_*).
 */

/**
 * Open Finance via Pluggy.
 *
 * Desabilitado em 2026-04-28. O backend (rotas, libs, models) permanece intacto.
 * Quando voltar a ser habilitado, a UI volta a expor as conexões e os resumos
 * voltam a agregar PluggyTransaction. Os dados existentes ficam preservados.
 */
export const OPEN_FINANCE_ENABLED = false as const;

/**
 * Apple In-App Purchase endpoints (`/api/iap/verify-receipt`, `/api/iap/notifications`).
 *
 * Default off: enquanto a flag estiver `false`, ambos os endpoints respondem 503.
 * O resto do app (Stripe, getEffectivePlan etc.) continua intacto.
 *
 * Para ligar em produção, setar `IAP_ENABLED=true` no ambiente da VPS e reiniciar.
 */
export function iapEnabled(): boolean {
  return process.env.IAP_ENABLED === "true";
}
