/**
 * Helpers compartilhados dos executores v2.
 *
 * Reusa helpers PUROS do projeto (Prisma, REWARDS, níveis, audit). Não importa
 * nada do bot legado. Toda mutação respeita `dryRun` (modo de teste sem gravar).
 */

import { prisma } from "@/lib/db";
import { REWARDS, getStreakMultiplier } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { logAudit } from "@/lib/audit";
import type { RecentEntity } from "../types";

export { prisma, REWARDS };

const DRY_ID = "dry-run";

/** ID sintético para entidades em modo dry-run (não persistidas). */
export function dryId(suffix?: string): string {
  return suffix ? `${DRY_ID}:${suffix}` : DRY_ID;
}

/** Parse numérico tolerante: aceita "R$ 10,00", "1.350,50", "39,00". */
export function toNum(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[^\d.,-]/g, "").trim();
  if (!s) return null;
  // Se tem vírgula e ponto, assume ponto = milhar e vírgula = decimal (pt-BR).
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function asStr(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

export function isYmd(v: unknown): v is string {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
}

/** Constrói um RecentEntity (alimenta a memória de correção/undo). */
export function entity(
  kind: RecentEntity["kind"],
  id: string,
  name: string,
  action: RecentEntity["action"],
  at: string,
  meta?: Record<string, unknown>,
): RecentEntity {
  return { kind, id, name, action, at, meta };
}

const STOP = new Set(["de", "da", "do", "das", "dos", "a", "o", "as", "os", "e", "ou", "no", "na", "em", "com", "para", "por", "que", "um", "uma", "ao", "à"]);

export function normalize(str: string): string {
  return str.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

/**
 * Fuzzy match nome→entidade (reaproveitado do legado, mantém comportamento).
 * Usado como FALLBACK quando a referência por ID (memória) não resolve.
 */
export function findBestMatch<T extends { id: string; name: string }>(items: T[], query: string): T | null {
  if (!items.length || !query) return null;
  const q = normalize(query);
  for (const it of items) if (normalize(it.name) === q) return it;
  for (const it of items) {
    const n = normalize(it.name);
    if (n.includes(q) && q.length >= 4) return it;
    if (q.includes(n) && n.length >= 4) return it;
  }
  const qWords = q.split(/\s+/).filter((w) => w.length >= 2);
  const qSig = qWords.filter((w) => !STOP.has(w));
  let best: T | null = null;
  let bestScore = -Infinity;
  let bestCov = 0;
  for (const it of items) {
    const iw = normalize(it.name).split(/\s+/).filter((w) => w.length >= 2);
    let positive = 0;
    let matchedSig = 0;
    for (const qw of qWords) {
      let local = 0;
      for (const w of iw) {
        if (w === qw) { local = Math.max(local, qw.length * 2); continue; }
        if (!STOP.has(qw) && !STOP.has(w) && (w.includes(qw) || qw.includes(w)) && Math.min(qw.length, w.length) >= 4) {
          local = Math.max(local, Math.min(qw.length, w.length));
        }
      }
      if (local > 0 && !STOP.has(qw)) matchedSig++;
      positive += local;
    }
    const unmatched = qSig.length - matchedSig;
    const score = positive - unmatched * 5;
    const cov = qSig.length > 0 ? matchedSig / qSig.length : 1;
    if (score > bestScore || (score === bestScore && cov > bestCov)) {
      bestScore = score; bestCov = cov; best = it;
    }
  }
  if (qSig.length >= 2 && bestCov <= 0.5) return null;
  if (qSig.length > 0 ? bestScore < 4 : bestScore < 3) return null;
  return best;
}

/**
 * Concede XP/coins ao usuário (espelha o padrão do legado). Respeita dryRun.
 * useMultiplier=true aplica o multiplicador de streak (hábitos/bônus).
 */
export async function awardXp(
  userId: string,
  opts: { baseXp: number; baseCoins?: number; detail: string; useMultiplier?: boolean; dryRun: boolean },
): Promise<{ xp: number; coins: number }> {
  const stats = await prisma.userStats.findUnique({ where: { userId } });
  if (!stats) return { xp: 0, coins: 0 };
  const mult = opts.useMultiplier ? getStreakMultiplier(stats.globalStreak) : 1;
  const xp = Math.round(opts.baseXp * mult);
  const coins = Math.round((opts.baseCoins ?? 0) * mult);
  if (!opts.dryRun && xp >= 0) {
    const newXp = stats.totalXp + xp;
    const { level, title } = calculateLevel(newXp);
    await prisma.userStats.update({
      where: { userId },
      data: { totalXp: { increment: xp }, totalCoins: { increment: coins }, level, title },
    });
    logAudit({ userId, action: "xp_earn", amount: xp, field: "totalXp", before: stats.totalXp, after: newXp, source: "whatsapp-v2", detail: opts.detail }).catch(() => {});
  }
  return { xp, coins };
}

export function xpSuffix(xp: number, coins: number): string {
  const parts: string[] = [];
  if (xp > 0) parts.push(`+${xp} XP`);
  if (coins > 0) parts.push(`+${coins} 🪙`);
  return parts.length ? ` ${parts.join(", ")}` : "";
}
