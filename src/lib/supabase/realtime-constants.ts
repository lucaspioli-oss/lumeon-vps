/**
 * Constantes de canais/eventos Realtime — SEPARADAS do cliente de propósito:
 * importar daqui não puxa o supabase-js (~230KB gzip) pro bundle. Contextos
 * globais (work-timer, presence) importam as constantes estaticamente e o
 * cliente via import() dinâmico, mantendo as LPs anônimas leves.
 */

/** Canal global de presença — todo usuário logado entra ao abrir o app. */
export const PRESENCE_CHANNEL = "presence:online";

/** Canal do chat de uma comunidade (sala única). */
export const communityChannel = (communityId: string) => `community:${communityId}`;

/** Eventos de broadcast do chat de comunidade. */
export const CHAT_EVENTS = {
  newMessage: "new_message",
  typing: "typing",
} as const;

/** Canal de sincronização do cronômetro de trabalho (um por usuário). */
export const workTimerChannel = (userId: string) => `work-timer:${userId}`;

/** Eventos de broadcast do cronômetro de trabalho. */
export const WORK_TIMER_EVENTS = {
  /** Estado mudou em algum aparelho — os demais devem re-buscar. */
  changed: "changed",
} as const;
