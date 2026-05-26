/**
 * Community rank utils — funções puras sem dependências server-only.
 *
 * Extraído de `./community.ts` pra poder ser usado em client components
 * (community-detail-client.tsx, etc.) sem puxar prisma/baileys/googleapis.
 */

export const RANK_THRESHOLDS = [
  { level: 1, minPoints: 0 },
  { level: 2, minPoints: 50 },
  { level: 3, minPoints: 200 },
  { level: 4, minPoints: 500 },
  { level: 5, minPoints: 1000 },
] as const;

export type RankLevel = 1 | 2 | 3 | 4 | 5;

/** Shape esperado de cada entrada em Community.rankConfig (JSON) */
export interface RankConfigEntry {
  level: number;
  name: string;
  color: string;
  glow: string; // "subtle" | "soft" | "medium" | "strong" | "intense"
  animated?: boolean;
}

/**
 * Calcula rank (1-5) a partir de pontos de reputação.
 */
export function calculateRank(points: number): RankLevel {
  let rank: RankLevel = 1;
  for (const threshold of RANK_THRESHOLDS) {
    if (points >= threshold.minPoints) {
      rank = threshold.level as RankLevel;
    }
  }
  return rank;
}

/**
 * Resolve o nome do rank pra uma comunidade específica a partir do rankConfig.
 * Fallback genérico se config estiver malformado.
 */
export function resolveRankName(rankConfig: unknown, level: number): string {
  const fallback = ["Iniciante", "Aprendiz", "Praticante", "Veterano", "Mestre"];
  if (!Array.isArray(rankConfig)) return fallback[level - 1] ?? "Iniciante";
  const entry = (rankConfig as RankConfigEntry[]).find((r) => r.level === level);
  return entry?.name ?? fallback[level - 1] ?? "Iniciante";
}

export function resolveRankConfig(
  rankConfig: unknown,
  level: number,
): RankConfigEntry | null {
  if (!Array.isArray(rankConfig)) return null;
  const entry = (rankConfig as RankConfigEntry[]).find((r) => r.level === level);
  return entry ?? null;
}
