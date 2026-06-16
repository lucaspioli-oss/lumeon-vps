/**
 * Modo Foco (iOS) — tabela canônica de pacotes de minutos.
 *
 * O backend é o dono de preço/minutos; o app espelha apenas para desenhar
 * os cards (kFocusMinutesPackages em focus_minutes.dart). O app envia só o
 * packageId — NUNCA confiar em preço/minutos vindos do cliente.
 *
 * Consumido por: POST /api/shop/purchase-minutes
 */

export interface FocusPackage {
  id: string;
  minutes: number;
  priceCoins: number;
}

export const FOCUS_PACKAGES: Record<string, FocusPackage> = {
  focus_15m: { id: "focus_15m", minutes: 15, priceCoins: 4 },
  focus_30m: { id: "focus_30m", minutes: 30, priceCoins: 8 },
  focus_60m: { id: "focus_60m", minutes: 60, priceCoins: 16 },
};

export function getFocusPackage(packageId: unknown): FocusPackage | null {
  if (typeof packageId !== "string") return null;
  return FOCUS_PACKAGES[packageId] ?? null;
}
