/**
 * Mapeamento dos erros tipados de `validateLaunchHash`/cliente REST para respostas
 * HTTP do POST /api/moodle/connections. `@/`-free → testável isoladamente.
 *
 * Mensagens em pt-BR, distintas por causa (o app mostra direto ao usuário):
 *  - launch inválido (siteid não bate / formato ruim) → 400, "reconectar"
 *  - token já inválido quando getSiteInfo rodou        → 400, mensagem diferente
 *  - timeout / redirect bloqueado (Moodle inacessível)  → 502
 */

import {
  MoodleLaunchValidationError,
  MoodleTokenInvalidError,
  MoodleTimeoutError,
  MoodleRedirectBlockedError,
} from "./client";

export interface LaunchErrorResponse {
  status: number;
  error: string;
}

/** Retorna a resposta mapeada, ou null se o erro não for reconhecido (→ 500 genérico). */
export function mapLaunchError(err: unknown): LaunchErrorResponse | null {
  if (err instanceof MoodleLaunchValidationError) {
    return { status: 400, error: "Callback inválido. Tente conectar novamente." };
  }
  if (err instanceof MoodleTokenInvalidError) {
    return { status: 400, error: "Sessão Moodle expirou antes de salvar. Tente novamente." };
  }
  if (err instanceof MoodleTimeoutError || err instanceof MoodleRedirectBlockedError) {
    return { status: 502, error: "Não conseguimos falar com o Moodle agora." };
  }
  return null;
}
