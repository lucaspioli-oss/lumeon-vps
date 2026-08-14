import { prisma } from "@/lib/db";
import type { Food } from "@prisma/client";
import { defaultLocale, type Locale } from "@/i18n/config";

// Biblioteca de Alimentos (página "Comida").
// Macros sempre por PORÇÃO BASE (portionQty + unit). O cliente escala por
// quantidade / portionQty. kcal validado no servidor via 4/4/9 quando ausente.

export type FoodDTO = {
  id: string;
  name: string; // resolvido para o locale do request (fallback pt-BR → name legado)
  namePt: string | null;
  nameEn: string | null;
  nameEs: string | null;
  brand: string | null;
  unit: string;
  portionQty: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  calciumMg: number | null;
  ironMg: number | null;
  source: string;
  barcode: string | null;
  verified: boolean;
  isFavorite: boolean;
  useCount: number;
  lastUsedAt: string | null;
};

type UserMeta = { isFavorite: boolean; useCount: number; lastUsedAt: string | null };

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Macro opcional: arredonda a 1 casa e nunca negativa; ausente vira null. */
function optMicro(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : round1(Math.max(0, n));
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

export type NormalizedFoodInput = {
  name: string;
  namePt: string;
  nameEn: string | null;
  nameEs: string | null;
  brand: string | null;
  unit: string;
  portionQty: number;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  calciumMg: number | null;
  ironMg: number | null;
  barcode: string | null;
};

/**
 * Valida + normaliza o corpo de criação/edição de um alimento.
 * Regras: nome obrigatório; portionQty > 0; ao menos uma macro/kcal > 0;
 * macros a 1 casa, kcal inteiro; kcal ausente/0 é calculado via 4/4/9.
 */
export function normalizeFoodInput(
  body: unknown
): { ok: true; data: NormalizedFoodInput } | { ok: false; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;

  const name = str(b.name);
  if (!name) return { ok: false, error: "Nome é obrigatório" };

  const unit = str(b.unit) ?? "g";

  let portionQty = num(b.portionQty);
  if (portionQty === null) portionQty = 100;
  if (portionQty <= 0) return { ok: false, error: "portionQty deve ser maior que 0" };

  const proteinG = round1(Math.max(0, num(b.proteinG) ?? 0));
  const carbsG = round1(Math.max(0, num(b.carbsG) ?? 0));
  const fatG = round1(Math.max(0, num(b.fatG) ?? 0));

  let caloriesKcal = num(b.caloriesKcal);
  if (caloriesKcal === null || caloriesKcal <= 0) {
    caloriesKcal = Math.round(proteinG * 4 + carbsG * 4 + fatG * 9);
  } else {
    caloriesKcal = Math.round(caloriesKcal);
  }

  if (caloriesKcal <= 0 && proteinG <= 0 && carbsG <= 0 && fatG <= 0) {
    return { ok: false, error: "Informe ao menos uma macro ou calorias maior que 0" };
  }

  return {
    ok: true,
    data: {
      name,
      namePt: name, // alimento criado pelo usuário: pt-BR = texto digitado (fallback)
      nameEn: str(b.nameEn),
      nameEs: str(b.nameEs),
      brand: str(b.brand),
      unit,
      portionQty: round1(portionQty),
      caloriesKcal,
      proteinG,
      carbsG,
      fatG,
      fiberG: optMicro(b.fiberG),
      sugarG: optMicro(b.sugarG),
      sodiumMg: optMicro(b.sodiumMg),
      calciumMg: optMicro(b.calciumMg),
      ironMg: optMicro(b.ironMg),
      barcode: str(b.barcode),
    },
  };
}

/** Nome do alimento resolvido para o locale (fallback: namePt → name legado). */
export function resolveFoodName(
  food: { name: string; namePt?: string | null; nameEn?: string | null; nameEs?: string | null },
  locale: Locale
): string {
  const byLocale = locale === "en" ? food.nameEn : locale === "es" ? food.nameEs : food.namePt;
  return byLocale ?? food.namePt ?? food.name;
}

export function toFoodDTO(food: Food, meta: UserMeta, locale: Locale = defaultLocale): FoodDTO {
  return {
    id: food.id,
    name: resolveFoodName(food, locale),
    namePt: food.namePt,
    nameEn: food.nameEn,
    nameEs: food.nameEs,
    brand: food.brand,
    unit: food.unit,
    portionQty: food.portionQty,
    caloriesKcal: food.caloriesKcal,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    fatG: food.fatG,
    fiberG: food.fiberG,
    sugarG: food.sugarG,
    sodiumMg: food.sodiumMg,
    calciumMg: food.calciumMg,
    ironMg: food.ironMg,
    source: food.source,
    barcode: food.barcode,
    verified: food.verified,
    isFavorite: meta.isFavorite,
    useCount: meta.useCount,
    lastUsedAt: meta.lastUsedAt,
  };
}

/**
 * Materializa o produto de um scan de código de barras como Food pesquisável e
 * registra FoodUsage — é isso que faz o alimento escaneado aparecer no filtro
 * "Recentes" da biblioteca (o fluxo de barcode salva a refeição com itens sem
 * foodId, então sem este registro o produto nunca entraria nos recentes).
 *
 * - Override pessoal → Food PESSOAL do usuário (valores corrigidos por ele não
 *   vazam para o catálogo global).
 * - Catálogo/OFF → Food GLOBAL com id determinístico `off:<barcode>` (mesma
 *   convenção do materializeOffFoods/off-bulk: corrida não duplica e curadoria
 *   existente é preservada pelo update vazio).
 *
 * Nunca lança: falha aqui não pode derrubar o scan.
 */
export async function recordBarcodeFoodUsage(
  userId: string,
  product: {
    barcode: string;
    name: string;
    brand?: string | null;
    servingSize?: string | null;
    per100g: boolean;
    caloriesKcal: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    source?: string;
    personalOverride?: boolean;
  }
): Promise<void> {
  try {
    // Porção base do Food: per100g → 100 g; senão tenta extrair "30 g"/"200 ml"
    // do servingSize; senão registra como 1 porção (macros já são por porção).
    let unit = "g";
    let portionQty = 100;
    if (!product.per100g) {
      const m = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i.exec(product.servingSize ?? "");
      const qty = m ? parseFloat(m[1].replace(",", ".")) : 0;
      if (qty > 0) {
        portionQty = qty;
        unit = m![2].toLowerCase();
      } else {
        unit = "porção";
        portionQty = 1;
      }
    }

    const values = {
      name: product.name,
      namePt: product.name,
      brand: product.brand ?? null,
      unit,
      portionQty,
      caloriesKcal: Math.round(product.caloriesKcal),
      proteinG: product.proteinG,
      carbsG: product.carbsG,
      fatG: product.fatG,
      source: product.source === "openfoodfacts" ? "openfoodfacts" : "barcode",
      barcode: product.barcode,
      verified: false,
    };

    let foodId: string;
    if (product.personalOverride) {
      const mine = await prisma.food.findFirst({
        where: { userId, barcode: product.barcode },
        select: { id: true },
      });
      if (mine) {
        await prisma.food.update({ where: { id: mine.id }, data: values });
        foodId = mine.id;
      } else {
        const created = await prisma.food.create({ data: { ...values, userId } });
        foodId = created.id;
      }
    } else {
      const existing = await prisma.food.findFirst({
        where: { userId: null, barcode: product.barcode },
        select: { id: true },
      });
      if (existing) {
        foodId = existing.id;
      } else {
        const up = await prisma.food.upsert({
          where: { id: `off:${product.barcode}` },
          update: {},
          create: { ...values, id: `off:${product.barcode}`, userId: null },
        });
        foodId = up.id;
      }
    }

    await prisma.foodUsage.upsert({
      where: { userId_foodId: { userId, foodId } },
      create: { userId, foodId },
      update: { useCount: { increment: 1 }, lastUsedAt: new Date() },
    });
  } catch (error) {
    console.error("[FoodLibrary] recordBarcodeFoodUsage failed:", error);
  }
}

// ───────────────────────── Busca textual / relevância ─────────────────────────
// Extraído de src/app/api/meals/foods/route.ts para ser reusado pelo resolvedor
// de refeições do bot (src/server/meals/resolveMealItems.ts): a busca da UI e a
// do chat passam a ranquear igual. Com `fuzzy`, tolera erro de digitação e
// palavra colada/separada ("bauduco"→"Bauducco", "semidesnatado"→"Semi Desnatado"),
// que é a realidade de quem digita/fala no WhatsApp. A busca da UI segue
// chamando sem fuzzy — comportamento inalterado.

export type RankableFood = {
  name: string;
  namePt?: string | null;
  nameEn?: string | null;
  nameEs?: string | null;
  brand?: string | null;
  verified?: boolean;
  source?: string | null;
  popularity?: number;
};

/** Normaliza para comparação: minúsculas + sem acentos ("maçã" → "maca"). */
export function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export const WORD_SEP = /[\s,;/()\-]+/;

const STOP = new Set(["de", "da", "do", "das", "dos", "a", "o", "as", "os", "e", "ou", "no", "na", "em", "com", "para", "por", "um", "uma"]);

/** Palavras significativas de um texto (sem conectivos, sem monossílabos). */
export function queryTokens(q: string): string[] {
  return normalizeText(q)
    .split(WORD_SEP)
    .filter((t) => t.length >= 2 && !STOP.has(t));
}

/**
 * FORMA / CORTE / EMBALAGEM — ruído puro: descreve como o alimento foi servido,
 * não o que ele é ("5 MEDALHÕES de filé mignon suíno"). Some da query antes do
 * match; quem cuida da escala é a quantidade.
 *
 * Motivação (13/ago/2026): o score exige que todo token case, então uma única
 * palavra de formato zerava um alimento que o próprio usuário tinha na
 * biblioteca — "medalhões de filé mignon suíno cru" não achava o "File mignon
 * suíno · Swift" que ele havia escaneado, e a refeição inteira virava chute da IA.
 */
const SHAPE_NOISE = new Set([
  "medalhao", "medalhoes", "bife", "bifes", "pedaco", "pedacos", "posta", "postas",
  "rodela", "rodelas", "fatia", "fatias", "tira", "tiras", "cubo", "cubos",
  "unidade", "unidades", "porcao", "porcoes", "colher", "colheres", "concha", "conchas",
  "copo", "copos", "prato", "pratos", "punhado", "punhados", "pote", "potes",
  "lata", "latas", "garrafa", "garrafas", "pacote", "pacotes", "embalagem", "sache", "saches",
  // Palavra de catálogo, não de alimento: a TACO chama o arroz branco comum de
  // "Arroz, TIPO 1, cozido". Contando "tipo" como qualificador, o genérico
  // perdia a penalidade de nome comprido e quem dizia só "arroz" não achava nada.
  "tipo", "tipos",
]);

/**
 * ESTADO DE PREPARO — o oposto do ruído: MUDA a tabela (arroz cru 358 kcal/100g
 * contra cozido 128), então nunca é simplesmente descartado. Vira um filtro:
 * estado diferente do que o alimento declara REPROVA o candidato; alimento que
 * não declara estado nenhum ("Filé mignon suíno" da Swift) aceita qualquer um.
 */
const STATE_CANON: Record<string, string> = {
  cru: "cru", crua: "cru", crus: "cru", cruas: "cru",
  cozido: "cozido", cozida: "cozido", cozidos: "cozido", cozidas: "cozido",
  grelhado: "grelhado", grelhada: "grelhado", grelhados: "grelhado", grelhadas: "grelhado",
  assado: "assado", assada: "assado", assados: "assado", assadas: "assado",
  frito: "frito", frita: "frito", fritos: "frito", fritas: "frito",
  refogado: "refogado", refogada: "refogado", refogados: "refogado", refogadas: "refogado",
  empanado: "empanado", empanada: "empanado", empanados: "empanado", empanadas: "empanado",
  defumado: "defumado", defumada: "defumado", defumados: "defumado", defumadas: "defumado",
};

/** Estado de preparo canônico de uma palavra, ou null. */
export function prepState(word: string): string | null {
  return STATE_CANON[word] ?? null;
}

/**
 * Tokens do jeito que o RESOLVEDOR precisa: conectivos fora, formato/corte fora,
 * estado de preparo separado (vira filtro, não termo de busca).
 * Se sobrar nada em `core` (o usuário disse só "cozido"), devolve os tokens
 * significativos como estão — melhor buscar com eles do que não buscar.
 */
export function matchTokens(q: string): { core: string[]; states: string[] } {
  const all = queryTokens(q);
  const states = [...new Set(all.map(prepState).filter((s): s is string => s !== null))];
  const core = all.filter((t) => !SHAPE_NOISE.has(t) && !STATE_CANON[t]);
  return { core: core.length > 0 ? core : all, states };
}

/**
 * Texto que não nomeia alimento nenhum — só preparo/formato ("cru", "2 fatias").
 * É o que impede o desmembramento de picar um nome no estilo da TACO
 * ("Frango, peito, cru") como se fosse uma lista de três alimentos.
 */
export function isNoiseOnly(text: string): boolean {
  const all = queryTokens(text);
  return all.length > 0 && all.every((t) => SHAPE_NOISE.has(t) || STATE_CANON[t] !== undefined);
}

/** true se algum token da query aponta para a marca do alimento (tolerando typo). */
export function brandMatches(brand: string | null | undefined, tokens: string[]): boolean {
  if (!brand) return false;
  const b = normalizeText(brand);
  const bWords = b.split(WORD_SEP).filter(Boolean);
  return tokens.some(
    (t) => t.length >= 3 && (b.includes(t) || bWords.some((w) => w.length >= 5 && t.length >= 5 && Math.abs(w.length - t.length) <= 2 && w.slice(0, 4) === t.slice(0, 4))),
  );
}

/** Levenshtein com corte: true se a distância entre a e b é <= max. */
function withinDistance(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (cur[j] < best) best = cur[j];
    }
    if (best > max) return false; // linha inteira já estourou o limite
    prev = cur;
  }
  return prev[b.length] <= max;
}

/** Palavras + pares adjacentes colados ("semi","desnatado" → "semidesnatado"). */
function withJoinedPairs(words: string[]): string[] {
  if (words.length < 2) return words;
  const out = words.slice();
  for (let i = 0; i < words.length - 1; i++) out.push(words[i] + words[i + 1]);
  return out;
}

// Score de UM token da query contra um texto normalizado. Início do texto >
// palavra inteira > palavra-prefixo > palavra aproximada > substring solta.
function tokenScore(t: string, words: string[], qt: string, fuzzy: boolean): number {
  if (t.startsWith(qt)) return 70; // "leite, de vaca..." começa com "leite"
  if (words.includes(qt)) return 60; // "vitamina de banana" tem a palavra "banana"
  if (words.some((w) => w.startsWith(qt))) return 40; // "bananada" começa com "banana"
  if (t.includes(qt)) return 20; // substring no meio de uma palavra
  if (fuzzy && qt.length >= 5 && words.some((w) => w.length >= 5 && withinDistance(w, qt, qt.length >= 7 ? 2 : 1))) {
    return 30; // "bauduco"/"balduco" ≈ "bauducco" (Whisper e digitação erram assim)
  }
  return 0;
}

/** Detalhe do match: score dos tokens que casaram + o que ficou de fora. */
export type MatchDetail = {
  /** Média dos tokens que casaram (0 se nenhum casou ou se o estado conflita). */
  score: number;
  /** Tokens da query que não casaram em campo nenhum. */
  missing: string[];
  /** true se a query pede um preparo e o alimento declara OUTRO ("cozido" × "cru"). */
  stateConflict: boolean;
};

/**
 * Relevância de um alimento contra a query tokenizada. Frase inteira exata/prefixo
 * num campo de nome ganha; senão cada token é pontuado em algum campo (nomes
 * valem cheio, marca vale menos) e o score é a média dos que casaram. Assim
 * "leite desnatado" ranqueia "Leite, de vaca, desnatado, UHT" (começa com "leite")
 * acima de "Iogurte, natural, leite desnatado" (tokens só no meio do nome).
 *
 * Quem decide o que fazer com token faltante é o chamador: a busca da UI
 * (`relevanceScore`) mantém o tudo-ou-nada; o resolvedor do bot tolera alguns
 * com penalidade, porque "parmesão FAIXA AZUL" continua sendo parmesão.
 */
export function relevanceDetail(food: RankableFood, nq: string, nqTokens: string[], fuzzy = false, states: string[] = []): MatchDetail {
  const names: string[] = [food.name, food.namePt, food.nameEn, food.nameEs].filter(Boolean).map((n) => normalizeText(n as string));
  if (names.some((t) => t === nq)) return { score: 100, missing: [], stateConflict: false }; // "banana" === "banana"
  if (names.some((t) => t.startsWith(nq))) return { score: 80, missing: [], stateConflict: false }; // "banana-prata" começa com "banana"
  const nameWords = names.map((t) => {
    const w = t.split(WORD_SEP).filter(Boolean);
    return fuzzy ? withJoinedPairs(w) : w;
  });
  // Preparo pedido × preparo declarado pelo alimento. Só reprova quando os dois
  // existem e divergem — "Filé mignon suíno" (sem estado) serve para "cru".
  if (states.length > 0) {
    const foodStates = [...new Set(nameWords.flat().map(prepState).filter((s): s is string => s !== null))];
    if (foodStates.length > 0 && !states.some((s) => foodStates.includes(s))) {
      return { score: 0, missing: [], stateConflict: true };
    }
  }
  const brand = food.brand ? normalizeText(food.brand) : null;
  let brandWords = brand ? brand.split(WORD_SEP).filter(Boolean) : [];
  if (fuzzy) brandWords = withJoinedPairs(brandWords);
  const perToken = nqTokens.map((qt) => {
    let best = 0;
    for (let i = 0; i < names.length; i++) best = Math.max(best, tokenScore(names[i], nameWords[i], qt, fuzzy));
    if (brand) best = Math.max(best, Math.min(tokenScore(brand, brandWords, qt, fuzzy), 50));
    return best;
  });
  const hits = perToken.filter((s) => s > 0);
  const missing = nqTokens.filter((_, i) => perToken[i] === 0);
  if (hits.length === 0) return { score: 0, missing, stateConflict: false };
  return { score: hits.reduce((a, b) => a + b, 0) / hits.length, missing, stateConflict: false };
}

/** Relevância tudo-ou-nada (busca da UI): token que não casa zera o alimento. */
export function relevanceScore(food: RankableFood, nq: string, nqTokens: string[], fuzzy = false): number {
  const d = relevanceDetail(food, nq, nqTokens, fuzzy);
  return d.missing.length > 0 ? 0 : d.score;
}

/**
 * Pontua uma lista contra a query, preservando a ordem de entrada.
 * Tokeniza com `queryTokens`: sem isso um "de" no meio ("torrada DE bauducco")
 * zerava o alimento inteiro, porque a preposição não casa em campo nenhum.
 */
export function scoreFoods<T extends RankableFood>(foods: T[], q: string, fuzzy = false): Array<{ food: T; score: number }> {
  const nq = normalizeText(q);
  const nqTokens = queryTokens(q);
  return foods.map((f) => ({ food: f, score: relevanceScore(f, nq, nqTokens, fuzzy) }));
}

/**
 * Versão do resolvedor: ignora formato/corte, trata preparo como filtro e
 * devolve o que faltou casar, para o chamador penalizar em vez de descartar.
 */
export function scoreFoodsDetailed<T extends RankableFood>(foods: T[], q: string, fuzzy = false): Array<{ food: T } & MatchDetail> {
  const nq = normalizeText(q);
  const { core, states } = matchTokens(q);
  return foods.map((f) => ({ food: f, ...relevanceDetail(f, nq, core, fuzzy, states) }));
}

export function displayNameFor<T extends RankableFood>(f: T, locale: string): string {
  return ((locale === "en" ? f.nameEn : locale === "es" ? f.nameEs : f.namePt) || f.namePt || f.name || "") as string;
}

// ── Pesos da ordenação da BUSCA DA UI ──────────────────────────────────────
// Só valem aqui: o resolvedor do bot (resolveMealItems) tem os seus próprios,
// calibrados contra limiares de confiança — por isso o ajuste é feito em
// rankFoods e não em scoreFoods, que os dois compartilham.
/** Qualificador que ninguém pediu empurra o item para baixo: buscando "filé",
 *  "Filé Mignon Suíno Em Tiras Congelado Sem Osso Sadia 800g" é ruído perto de
 *  "Filé mignon suíno". Isento quando a marca foi citada na busca. */
const UI_EXTRA_TOKEN_PENALTY = 4;
const UI_MAX_EXTRA_PENALTY = 24;
/** Produto de marca importado do OpenFoodFacts não é curado (nome bagunçado,
 *  macros de terceiros). Perde para o genérico verificado — mas só quando a
 *  busca NÃO cita a marca, senão quem procura "requeijão qualitá" não acha. */
const UI_UNCURATED_PENALTY = 14;
/** popularity (0-100, curado) vira até +30: é o que sabe que a batata padrão do
 *  brasileiro é a inglesa, não a baroa, sem depender de histórico de uso. */
const UI_POPULARITY_WEIGHT = 0.3;

/**
 * Reordena o pool para a busca da UI: relevância textual ajustada por ruído no
 * nome, curadoria da fonte e popularidade do alimento; empate cai em verificado
 * → nome mais curto → alfabético. Resolve a ordenação alfabética pura, que
 * jogava "Alimento para bebês... banana" acima de "Banana" só porque "A" < "B".
 */
export function rankFoods<T extends RankableFood>(foods: T[], q: string, locale: string, fuzzy = false): T[] {
  const qTokens = queryTokens(q);
  const scored = scoreFoods(foods, q, fuzzy).map((s) => {
    const dn = displayNameFor(s.food, locale);
    let score = s.score;
    if (score > 0) {
      const brandHit = brandMatches(s.food.brand, qTokens);
      if (!brandHit) {
        const extra = Math.max(0, queryTokens(dn).length - qTokens.length);
        score -= Math.min(UI_MAX_EXTRA_PENALTY, extra * UI_EXTRA_TOKEN_PENALTY);
        if (s.food.source === "openfoodfacts") score -= UI_UNCURATED_PENALTY;
      }
      score += (s.food.popularity ?? 0) * UI_POPULARITY_WEIGHT;
    }
    return { ...s, score, dn };
  });
  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    const byVerified = (b.food.verified ? 1 : 0) - (a.food.verified ? 1 : 0);
    if (byVerified !== 0) return byVerified;
    if (a.dn.length !== b.dn.length) return a.dn.length - b.dn.length;
    return a.dn.localeCompare(b.dn);
  });
  return scored.map((s) => s.food);
}

// Desempate de preparo dentro do grupo, quando a popularidade empata (típico do
// que ainda não foi curado). O que não casa com nenhum termo vai para o fim.
const PREP_ORDER = [
  /\bcru(a|s|as)?\b/,
  /\bcozid[oa]s?\b/,
  /\bassad[oa]s?\b/,
  /\bgrelhad[oa]s?\b/,
  /\brefogad[oa]s?\b/,
  /\bfrit[oa]s?\b/,
  /milanesa/,
];

function prepRank(dn: string): number {
  const n = normalizeText(dn);
  for (let i = 0; i < PREP_ORDER.length; i++) if (PREP_ORDER[i].test(n)) return i;
  return PREP_ORDER.length;
}

/**
 * Junta as variantes do mesmo alimento em sequência, preservando a ordem em que
 * o primeiro item de cada grupo aparece. Sem isso a lista intercala alimentos
 * diferentes ("Batata, doce, crua" → "Batata, baroa, crua" → "Batata, doce,
 * cozida"); com isso as batatas inglesas saem juntas, a mais consumida na frente
 * ("Batata, inglesa, cozida" antes da crua).
 *
 * Grupo = os dois primeiros segmentos do nome ("Batata, inglesa"), que é como
 * TACO e USDA nomeiam (substantivo + variedade + preparo). Nome sem vírgula —
 * o padrão de produto de marca — vira grupo de um item só.
 */
export function groupVariants<T extends RankableFood>(foods: T[], locale: string): T[] {
  const groups = new Map<string, T[]>();
  const order: string[] = [];
  for (const f of foods) {
    const dn = displayNameFor(f, locale);
    const parts = dn.split(",").map((p) => normalizeText(p)).filter(Boolean);
    const key = parts.length >= 3 ? `${parts[0]}|${parts[1]}` : normalizeText(dn);
    if (!groups.has(key)) {
      groups.set(key, []);
      order.push(key);
    }
    groups.get(key)!.push(f);
  }
  return order.flatMap((k) => {
    const items = groups.get(k)!;
    if (items.length < 2) return items;
    // Mais consumido primeiro; empate cai no preparo e, por fim, na ordem de
    // relevância que já vinha (sort estável).
    return items
      .map((f, i) => ({ f, i, pop: f.popularity ?? 0, p: prepRank(displayNameFor(f, locale)) }))
      .sort((a, b) => b.pop - a.pop || a.p - b.p || a.i - b.i)
      .map((x) => x.f);
  });
}

/**
 * Anexa metadados do usuário (favorito / uso) a uma lista de alimentos,
 * preservando a ordem recebida. Faz 2 queries agregadas, não N+1.
 */
export async function attachUserMeta(
  foods: Food[],
  userId: string,
  locale: Locale = defaultLocale
): Promise<FoodDTO[]> {
  const ids = foods.map((f) => f.id);
  if (ids.length === 0) return [];

  const [favs, usages] = await Promise.all([
    prisma.foodFavorite.findMany({
      where: { userId, foodId: { in: ids } },
      select: { foodId: true },
    }),
    prisma.foodUsage.findMany({
      where: { userId, foodId: { in: ids } },
      select: { foodId: true, useCount: true, lastUsedAt: true },
    }),
  ]);

  const favSet = new Set(favs.map((f) => f.foodId));
  const usageMap = new Map(usages.map((u) => [u.foodId, u]));

  return foods.map((f) =>
    toFoodDTO(
      f,
      {
        isFavorite: favSet.has(f.id),
        useCount: usageMap.get(f.id)?.useCount ?? 0,
        lastUsedAt: usageMap.get(f.id)?.lastUsedAt?.toISOString() ?? null,
      },
      locale
    )
  );
}
