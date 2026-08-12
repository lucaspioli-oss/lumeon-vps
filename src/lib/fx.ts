import { prisma } from "@/lib/db";

// Conversão de moeda com degradação graciosa.
// Camadas de cache: memória (processo) → tabela FxRate (banco) → API grátis sem
// chave. Se a tabela não existir ou a busca falhar, usa a última taxa conhecida;
// em último caso retorna 1 (nunca quebra o consumidor — sync de ads ou LP).
//
// Originou-se do sync do Meta (contas em USD/EUR -> BRL na expansão ES/EN) e foi
// generalizado p/ qualquer par (base -> quote), usado também na localização de
// preço das landing pages (BRL/USD -> moeda local do visitante).

const DEFAULT_QUOTE = "BRL";

function ymd(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

// Cache em memória por processo: evita martelar a API quando a tabela FxRate
// não está migrada (degradação graciosa) ou entre requests da mesma LP.
const MEM_TTL_MS = 6 * 60 * 60 * 1000; // 6h
const memCache = new Map<string, { rate: number; exp: number }>();

function memGet(key: string): number | null {
  const hit = memCache.get(key);
  if (hit && hit.exp > nowMs()) return hit.rate;
  return null;
}

function memSet(key: string, rate: number): void {
  memCache.set(key, { rate, exp: nowMs() + MEM_TTL_MS });
  if (memCache.size > 500) {
    // poda simples: descarta a entrada mais antiga inserida
    const oldest = memCache.keys().next().value;
    if (oldest) memCache.delete(oldest);
  }
}

// `Date.now()` isolado p/ facilitar leitura; usa o relógio real do processo.
function nowMs(): number {
  return new Date().getTime();
}

/**
 * Retorna quantas unidades de `quote` valem 1 unidade de `base` na data `onDate`.
 * `base === quote` (ou base vazio) → 1.
 */
export async function getFxRate(
  base: string,
  quote: string = DEFAULT_QUOTE,
  onDate: Date | string = new Date(),
): Promise<number> {
  const b = (base || quote).toUpperCase();
  const q = (quote || DEFAULT_QUOTE).toUpperCase();
  if (b === q) return 1;

  const dateStr = typeof onDate === "string" ? onDate.slice(0, 10) : ymd(onDate);
  const dateObj = new Date(dateStr + "T00:00:00Z");
  const memKey = `${b}:${q}:${dateStr}`;

  // 0. cache em memória
  const mem = memGet(memKey);
  if (mem != null) return mem;

  // 1. cache exato no banco
  try {
    const cached = await prisma.fxRate.findUnique({
      where: { base_quote_date: { base: b, quote: q, date: dateObj } },
    });
    if (cached) {
      memSet(memKey, cached.rate);
      return cached.rate;
    }
  } catch (e) {
    console.error("[fx] leitura de cache falhou:", e);
  }

  // 2. busca remota e persiste
  const fetched = await fetchFxRate(b, q, dateStr);
  if (fetched != null) {
    memSet(memKey, fetched);
    try {
      await prisma.fxRate.upsert({
        where: { base_quote_date: { base: b, quote: q, date: dateObj } },
        create: { base: b, quote: q, date: dateObj, rate: fetched, source: "remote" },
        update: { rate: fetched, source: "remote" },
      });
    } catch (e) {
      console.error("[fx] persistência falhou:", e);
    }
    return fetched;
  }

  // 3. fallback: última taxa conhecida do par
  try {
    const last = await prisma.fxRate.findFirst({
      where: { base: b, quote: q },
      orderBy: { date: "desc" },
    });
    if (last) return last.rate;
  } catch {
    /* ignore */
  }

  // 4. degradação graciosa
  console.warn(`[fx] sem taxa ${b}->${q} em ${dateStr}; usando 1.0`);
  return 1;
}

/** Atalho retrocompatível: quantos BRL vale 1 unidade de `base`. */
export async function getFxToBrl(
  base: string,
  onDate: Date | string = new Date(),
): Promise<number> {
  return getFxRate(base, DEFAULT_QUOTE, onDate);
}

async function fetchFxRate(base: string, quote: string, dateStr: string): Promise<number | null> {
  const today = new Date().toISOString().slice(0, 10);
  try {
    // Taxa do dia (grátis, sem chave) — uma chamada devolve todas as moedas.
    if (dateStr >= today) {
      const res = await fetch(`https://open.er-api.com/v6/latest/${base}`, { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as { rates?: Record<string, number> };
        const r = json.rates?.[quote];
        if (typeof r === "number" && r > 0) return round6(r);
      }
    }
    // Histórico (grátis).
    const res2 = await fetch(
      `https://api.exchangerate.host/${dateStr}?base=${base}&symbols=${quote}`,
      { cache: "no-store" },
    );
    if (res2.ok) {
      const json = (await res2.json()) as { rates?: Record<string, number> };
      const r = json.rates?.[quote];
      if (typeof r === "number" && r > 0) return round6(r);
    }
  } catch (e) {
    console.error(`[fx] fetch falhou ${base}->${quote} ${dateStr}:`, e);
  }
  return null;
}

/** Pré-popula as taxas do dia para as moedas mais usadas (cron sync-fx). */
export async function refreshFxRates(
  bases: string[] = ["USD", "EUR"],
): Promise<{ base: string; rate: number }[]> {
  const out: { base: string; rate: number }[] = [];
  for (const base of bases) {
    const rate = await getFxToBrl(base, new Date());
    out.push({ base, rate });
  }
  return out;
}
