import type { BadgeDefinition } from "@/types";

/**
 * Dispara evento de badge unlocked para o GamificationModals processar.
 * Usar em componentes que fazem fetch interno e recebem newBadges na resposta.
 */
export function emitBadgeUnlock(newBadges: BadgeDefinition[]) {
  if (typeof window === "undefined" || !newBadges?.length) return;
  window.dispatchEvent(
    new CustomEvent("badge-unlocked", { detail: { newBadges } })
  );
}

/**
 * Dispara evento de level-up para o GamificationModals processar.
 * Usar em componentes que fazem fetch interno e recebem leveledUp na resposta.
 */
export function emitLevelUp(level: number, title: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("level-up", { detail: { level, title } })
  );
}
