/**
 * Feature flags do app. Valores hard-coded são intencionais — quando uma
 * feature for re-habilitada basta mudar para `true` neste arquivo.
 *
 * Para flags que precisam variar por ambiente, exponha via env var (NEXT_PUBLIC_*).
 */

import { isAdmin } from "@/lib/admin";

/**
 * Open Finance via Pluggy — INATIVO por custo.
 *
 * Desabilitado em 2026-04-28. O backend (rotas, libs, models) permanece intacto.
 * Quando voltar a ser habilitado, a UI volta a expor as conexões e os resumos
 * voltam a agregar PluggyTransaction. Os dados existentes ficam preservados.
 *
 * 07/ago/2026 — auditoria: a flag desligava a UI e o `connect-token`, mas o
 * webhook de entrada continuou aberto. O Pluggy seguiu entregando por meses e
 * o app acumulou 1.698 rejeições por token (ruído puro, nenhum processamento).
 * Agora TODA superfície que fala com a API da Pluggy respeita esta flag:
 *
 *   - `POST /api/pluggy/connect-token`     → 503
 *   - `POST /api/pluggy/items`             → 503 (criar conexão)
 *   - `DELETE /api/pluggy/items/[itemId]`  → 503 (não remove nada)
 *   - `POST /api/pluggy/items/[itemId]/sync` → 503
 *   - `POST /api/pluggy/webhook`           → 200 e ignora, sem log
 *   - `ensureWebhookRegistered()`          → no-op
 *
 * O que NÃO é afetado, de propósito: leitura do que já foi importado
 * (`accounts`, `transactions`, `loans`, `finance-summary`, `classify`,
 * `reclassify`) continua servindo do Postgres local. Nenhum registro foi
 * apagado — 11 conexões e as transações até 28/abr/2026 seguem no banco.
 *
 * Para reativar: `true` aqui + reconferir a URL do webhook no painel Pluggy
 * (precisa do `?token=<PLUGGY_WEBHOOK_SECRET>`). Atenção: ao religar, o
 * primeiro sync pode trazer meses de transações retroativas de uma vez —
 * avaliar silenciar alertas de orçamento antes.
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

/**
 * Carteira de investimentos (backend `fin-core` em 127.0.0.1:3140) — restrita a
 * admin.
 *
 * Não é cautela genérica: são duas dívidas concretas do serviço, e abrir para a
 * base antes de quitá-las cria problema real.
 *
 *  1. **O parser de nota só foi validado com RICO/SINACOR.** Nota de outra
 *     corretora cai em `NOTE_PARSE_FAILED` (422) — o usuário veria a feature
 *     recusar o arquivo dele sem ter o que fazer a respeito.
 *  2. **O fin-core ainda não expõe `DELETE /subjects/:id`.** A primeira nota
 *     vincula o CPF do titular por TOFU (guardado como HMAC, nunca em claro),
 *     e hoje não existe caminho de exclusão — ou seja, não há como atender a
 *     um pedido de esquecimento de terceiro (LGPD art. 18).
 *
 * Para abrir à base: implementar a rota de exclusão no fin-core, validar ao
 * menos uma segunda corretora no parser, e só então trocar esta função por uma
 * checagem de plano. Nenhuma das duas é opcional.
 */
export function investmentsEnabledFor(email: string | null | undefined): boolean {
  return isAdmin(email);
}
