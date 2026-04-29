import { prisma } from "./db";

const KEY_PREFIX = "_revcache:";

export type CacheEntry = { data: unknown; storedAt: number };

export async function getCacheEntry(key: string): Promise<CacheEntry | null> {
  try {
    const row = await prisma.adminConfig.findUnique({
      where: { key: KEY_PREFIX + key },
    });
    if (!row) return null;
    const parsed = JSON.parse(row.value) as CacheEntry;
    if (typeof parsed?.storedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setCacheEntry(key: string, data: unknown): Promise<void> {
  try {
    const value = JSON.stringify({ data, storedAt: Date.now() });
    await prisma.adminConfig.upsert({
      where: { key: KEY_PREFIX + key },
      create: { key: KEY_PREFIX + key, value },
      update: { value },
    });
  } catch (e) {
    console.error("[revenue-cache] Failed to persist:", e);
  }
}

/**
 * Invalida entradas de cache. Aceita chave exata ou prefixo (com `*` no fim).
 * Ex.: invalidateCacheEntries("global", "period:*").
 */
export async function invalidateCacheEntries(...keys: string[]): Promise<void> {
  const exact: string[] = [];
  const prefixes: string[] = [];
  for (const k of keys) {
    if (k.endsWith("*")) prefixes.push(KEY_PREFIX + k.slice(0, -1));
    else exact.push(KEY_PREFIX + k);
  }
  try {
    await Promise.all([
      exact.length > 0
        ? prisma.adminConfig.deleteMany({ where: { key: { in: exact } } })
        : Promise.resolve(),
      ...prefixes.map(p => prisma.adminConfig.deleteMany({ where: { key: { startsWith: p } } })),
    ]);
  } catch (e) {
    console.error("[revenue-cache] Failed to invalidate:", e);
  }
}
