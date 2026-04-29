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
