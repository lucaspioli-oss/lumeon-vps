/**
 * Resolvedor de itens de refeição: BIBLIOTECA primeiro, IA só no resíduo.
 *
 * Motivação (bugs reais de 13/ago/2026 pelo WhatsApp): o bot estimava TUDO por
 * IA, mesmo quando o alimento já estava na biblioteca do usuário — "20g de
 * torrada Bauducco" virou chute de 90 kcal um minuto depois de o próprio
 * usuário ter escaneado o código de barras do produto (377 kcal/100g → 75 kcal),
 * e "requeijão cremoso" sem quantidade caiu na porção padrão de 100g.
 *
 * Aqui a quantidade é determinística (parse do texto, não do LLM) e os macros
 * saem da tabela real do alimento quando ele existe. A IA vira exceção, não
 * regra — o que também corta custo e latência.
 *
 * Precedência de match: recentes do usuário (FoodUsage) → alimentos pessoais →
 * catálogo global (marca `off:`/`mcdonalds:` e genéricos TACO/USDA).
 */

import type { Food } from "@prisma/client";
import { prisma } from "@/lib/db";
import { defaultLocale, type Locale } from "@/i18n/config";
import { estimateFromText } from "./estimateFromText";
import { brandMatches, isNoiseOnly, matchTokens, normalizeText, queryTokens, resolveFoodName, scoreFoodsDetailed } from "./foodLibrary";

export type MealItemInput = {
  /** Nome do alimento como o usuário disse ("torrada Bauducco"). */
  name: string;
  /** Quantidade, se o usuário informou. */
  quantity?: number | null;
  /** Unidade da quantidade ("g", "ml", "fatia", "unidade"…). */
  unit?: string | null;
};

/** Procedência do item — vira o ícone na resposta e a métrica de acerto. */
export type ItemOrigin = "recent" | "personal" | "catalog" | "ai";

export type ResolvedMealItem = {
  name: string;
  portion: string | null;
  caloriesKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  /** Alimento da biblioteca que originou o item (alimenta FoodUsage/"Recentes"). */
  foodId: string | null;
  origin: ItemOrigin;
};

export type ResolveMealResult = {
  items: ResolvedMealItem[];
  totals: { caloriesKcal: number; proteinG: number; carbsG: number; fatG: number };
  suggestedQuality: "healthy" | "ok" | "heavy" | null;
  /** true se algum item precisou da IA (telemetria de cobertura da biblioteca). */
  usedAi: boolean;
};

// ─────────────────────────────── Unidades ───────────────────────────────

const UNIT_ALIASES: Record<string, string> = {
  g: "g", gr: "g", grama: "g", gramas: "g",
  kg: "kg", quilo: "kg", quilos: "kg", kilo: "kg", kilos: "kg",
  ml: "ml", mililitro: "ml", mililitros: "ml",
  l: "l", lt: "l", litro: "l", litros: "l",
  un: "un", uni: "un", unidade: "un", unidades: "un",
  fatia: "fatia", fatias: "fatia",
  colher: "colher", colheres: "colher",
  copo: "copo", copos: "copo",
  pote: "pote", potes: "pote",
  lata: "lata", latas: "lata",
  dose: "dose", doses: "dose",
  scoop: "scoop", scoops: "scoop",
  barra: "barra", barras: "barra",
  xicara: "xicara", xicaras: "xicara",
  porcao: "porcao", porcoes: "porcao",
};

const QTY_RE =
  /(\d+(?:[.,]\d+)?)\s*(kg|quilos?|kilos?|gramas?|gr|g|mililitros?|ml|litros?|lt|l|unidades?|uni|un|fatias?|colheres|colher|copos?|potes?|latas?|doses?|scoops?|barras?|x[ií]caras?|por[cç][oõ]es|por[cç][aã]o)?\b/i;

/** Unidade normalizada (sem acento, singular); null se desconhecida. */
export function normalizeUnit(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const u = normalizeText(raw).replace(/\.$/, "");
  return UNIT_ALIASES[u] ?? null;
}

/**
 * Extrai quantidade + unidade de um texto livre ("20g de torrada" → 20 g).
 * kg/l são convertidos para g/ml. Sem unidade explícita, unit = null (o chamador
 * interpreta na unidade do próprio alimento).
 */
export function parseQuantity(text: string): { qty: number | null; unit: string | null } {
  const m = QTY_RE.exec(text);
  if (!m) return { qty: null, unit: null };
  const qty = parseFloat(m[1].replace(",", "."));
  if (!Number.isFinite(qty) || qty <= 0) return { qty: null, unit: null };
  const unit = normalizeUnit(m[2] ?? null);
  if (unit === "kg") return { qty: qty * 1000, unit: "g" };
  if (unit === "l") return { qty: qty * 1000, unit: "ml" };
  return { qty, unit };
}

/**
 * Remove a quantidade do nome ("20g de torrada Bauducco" → "torrada Bauducco").
 * Sem isso o token "20g" entra na busca, não casa com campo nenhum e derruba o
 * match inteiro (o ranking exige que todos os tokens casem).
 */
export function stripQuantity(text: string): string {
  const m = QTY_RE.exec(text);
  if (!m) return text.trim();
  const out = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^(de|da|do)\s+/i, "")
    .trim();
  return out || text.trim();
}

/**
 * "20g de proteína", "300 kcal": a medida é de um NUTRIENTE, não do alimento.
 * Tratar isso como peso do produto foi o que fez o v2 registrar "hydro protein
 * de 20g de proteína" como 20 gramas de produto. Nesses casos a quantidade é
 * descartada e o texto vai inteiro para o estimador, que sabe usar o número
 * como âncora nutricional.
 */
const NUTRIENT_QTY =
  /\d+\s*(g|gr|gramas?|mg|kcal|cal|calorias?)\s*(de\s+)?(proteina|protein|carboidratos?|carbo|carbs?|gorduras?|fat|fibras?|fiber|acucar|sugar|sodio|sodium|caloria|calorias|kcal)\b/;

export function mentionsNutrientQuantity(text: string): boolean {
  return NUTRIENT_QTY.test(normalizeText(text));
}

type UnitKind = "mass" | "volume" | "count";

function unitKind(u: string | null): UnitKind | null {
  if (!u) return null;
  if (u === "g" || u === "kg") return "mass";
  if (u === "ml" || u === "l") return "volume";
  return "count";
}

function formatPortion(qty: number, unit: string): string {
  const n = Math.round(qty * 10) / 10;
  return unit === "g" || unit === "ml" ? `${n}${unit}` : `${n} ${unit}`;
}

/**
 * Número sem unidade abaixo disto ("5 medalhões", "2 ovos") é CONTAGEM, não peso.
 * Sem esse piso, `factor = qty / portionQty` lia "5" como 5 gramas e devolvia
 * 14 kcal de filé mignon. Acima dele o número solto é peso mesmo ("100 de arroz",
 * com o "g" comido na digitação).
 */
const BARE_COUNT_MAX = 20;

/** Escala resolvida, ou o pedido de peso quando só a IA sabe quanto pesa a porção. */
type Scale = { kind: "ok"; factor: number; portion: string } | { kind: "needs-weight" } | null;

/**
 * Fator de escala do alimento para a quantidade pedida.
 * Sem quantidade → 1 porção do RÓTULO (não 100g: a torrada Bauducco é 30g).
 * Massa×volume é tolerado 1:1 (rótulo de líquido usa a mesma base numérica).
 * Medida caseira contra alimento em g/ml não vira null direto: devolve
 * "needs-weight" — a IA estima só QUANTO PESA ("5 medalhões ≈ 500g") e os macros
 * continuam saindo da tabela real do alimento (FoodServing ficou fora do escopo).
 */
function scaleFor(food: Food, qty: number | null, unit: string | null): Scale {
  const foodUnit = normalizeUnit(food.unit) ?? "g";
  const foodKind = unitKind(foodUnit) ?? "count";
  const portionQty = food.portionQty > 0 ? food.portionQty : 100;

  if (qty === null) return { kind: "ok", factor: 1, portion: formatPortion(portionQty, foodUnit) };

  const askedKind = unitKind(unit);
  if (askedKind === null) {
    if (foodKind !== "count" && qty <= BARE_COUNT_MAX) return { kind: "needs-weight" };
    return { kind: "ok", factor: qty / portionQty, portion: formatPortion(qty, foodUnit) };
  }
  if (askedKind === "count" && foodKind !== "count") return { kind: "needs-weight" };
  if (askedKind !== "count" && foodKind === "count") return null;
  return { kind: "ok", factor: qty / portionQty, portion: formatPortion(qty, unit as string) };
}

// ─────────────────────────── Candidatos e ranking ───────────────────────────

const MIN_SCORE_KNOWN = 50; // já é do usuário (recente/pessoal) → basta relevância razoável
/**
 * Alimento que o usuário nunca usou precisa de quase-certeza: nome praticamente
 * igual ou marca citada. Genérico ("arroz") casava com "Arroz carreteiro" — que
 * é outro prato. Abaixo disso vale mais a IA, que tem a TACO no prompt.
 */
const MIN_SCORE_CATALOG = 70;
const RECENT_BONUS = 20; // já usou esse alimento → é quase certo que é ele
const PERSONAL_BONUS = 10; // cadastrado/corrigido pelo próprio usuário
const BRAND_BONUS = 15; // o usuário citou a marca e o alimento é dessa marca
/**
 * Qualificador que ninguém pediu é quase sempre o item errado: "feijão" casava
 * com "Feijão, broto, cru" e com "File mignon suíno acebolado, arroz e feijão".
 * Cada token sobrando no nome derruba a confiança. A isenção vale só quando o
 * usuário CITOU a marca — aí nome comprido de produto ("Leite UHT Semi Desnatado
 * 1% Italac") é esperado e não deve ser punido.
 */
const EXTRA_TOKEN_PENALTY = 15;
const MAX_EXTRA_PENALTY = 30;
const POOL_LIMIT = 150;
/**
 * Palavra da FRASE que o alimento não tem ("parmesão FAIXA AZUL", "requeijão da
 * QUALITÁ"): custa caro, mas não elimina — é quase sempre marca ou detalhe de
 * embalagem. O que elimina é a palavra faltante ser ela própria um ALIMENTO
 * ("leite de COCO" nunca pode virar leite de vaca) — ver `missingIsHarmless`.
 */
const MISSING_TOKEN_PENALTY = 14;
const MAX_MISSING = 2;

type Candidate = { food: Food; recent: boolean; personal: boolean };

function tokenWhere(tokens: string[], mode: "and" | "or") {
  const perToken = tokens.map((t) => ({
    OR: [
      { name: { contains: t, mode: "insensitive" as const } },
      { namePt: { contains: t, mode: "insensitive" as const } },
      { nameEn: { contains: t, mode: "insensitive" as const } },
      { nameEs: { contains: t, mode: "insensitive" as const } },
      { brand: { contains: t, mode: "insensitive" as const } },
    ],
  }));
  return mode === "and" ? { AND: perToken } : { OR: perToken };
}

/**
 * Monta o pool de candidatos. Recentes e pessoais entram inteiros (são poucos e
 * altamente prováveis); o catálogo entra por busca textual — primeiro exigindo
 * todos os tokens, depois relaxando para OR de prefixos quando vem pouca coisa
 * (é o que salva "bauduco" → "Bauducco" e "semidesnatado" → "Semi Desnatado",
 * que o `contains` literal jamais acharia).
 */
async function loadKnownFoods(userId: string): Promise<Candidate[]> {
  const [usages, personal] = await Promise.all([
    prisma.foodUsage.findMany({ where: { userId }, include: { food: true }, orderBy: { lastUsedAt: "desc" }, take: 200 }),
    prisma.food.findMany({ where: { userId }, take: 100 }),
  ]);

  const byId = new Map<string, Candidate>();
  for (const u of usages) if (u.food) byId.set(u.food.id, { food: u.food, recent: true, personal: u.food.userId === userId });
  for (const f of personal) {
    const prev = byId.get(f.id);
    byId.set(f.id, { food: f, recent: prev?.recent ?? false, personal: true });
  }
  return [...byId.values()];
}

async function buildPool(userId: string, query: string, known: Candidate[]): Promise<Candidate[]> {
  // `core`: sem conectivos, sem formato/preparo. Buscar o catálogo por
  // "medalhoes" ou "cru" no AND devolvia zero candidatos.
  const tokens = matchTokens(query).core;
  if (tokens.length === 0) return [];

  const byId = new Map<string, Candidate>(known.map((c) => [c.food.id, c]));

  const scope = { OR: [{ userId }, { userId: null }] };
  let catalog = await prisma.food.findMany({
    where: { AND: [scope, tokenWhere(tokens, "and")] },
    take: 60,
  });
  if (catalog.length < 8) {
    const prefixes = tokens.map((t) => (t.length >= 6 ? t.slice(0, t.length - 2) : t));
    catalog = catalog.concat(
      await prisma.food.findMany({
        where: { AND: [scope, tokenWhere(prefixes, "or")] },
        take: POOL_LIMIT,
      }),
    );
  }
  for (const f of catalog) if (!byId.has(f.id)) byId.set(f.id, { food: f, recent: false, personal: f.userId === userId });

  return [...byId.values()];
}

/**
 * A palavra que sobrou na frase é inofensiva (marca, embalagem, detalhe) ou é
 * outro ALIMENTO? "parmesão faixa azul" continua sendo parmesão; "leite de coco"
 * não é leite de vaca. O teste é objetivo: existe alimento genérico no catálogo
 * cujo nome COMEÇA com essa palavra? "coco" sim, "faixa"/"azul" não.
 * Cache por processo — é uma pergunta sobre o catálogo, não sobre o usuário.
 */
const foodWordCache = new Map<string, boolean>();

async function isFoodWord(token: string): Promise<boolean> {
  const cached = foodWordCache.get(token);
  if (cached !== undefined) return cached;
  const hit = await prisma.food
    .findFirst({
      where: {
        userId: null,
        OR: [
          { namePt: { startsWith: token, mode: "insensitive" } },
          { name: { startsWith: token, mode: "insensitive" } },
        ],
      },
      select: { id: true },
    })
    .catch(() => null);
  const isFood = hit !== null;
  foodWordCache.set(token, isFood);
  return isFood;
}

/** true se TODAS as palavras faltantes forem inofensivas (marca/embalagem/detalhe). */
async function missingIsHarmless(missing: string[]): Promise<boolean> {
  for (const t of missing) if (await isFoodWord(t)) return false;
  return true;
}

/** Melhor alimento da biblioteca para o item, ou null se nada é confiável. */
async function matchFood(
  userId: string,
  item: MealItemInput,
  qty: number | null,
  unit: string | null,
  known: Candidate[],
): Promise<{ candidate: Candidate; scale: NonNullable<Scale> } | null> {
  const pool = await buildPool(userId, item.name, known);
  if (pool.length === 0) return null;

  const tokens = matchTokens(item.name).core;
  const scored = scoreFoodsDetailed(pool.map((c) => c.food), item.name, true)
    .map((s, i) => {
      const c = pool[i];
      // Fora: nada casou, preparo conflitante ("cozido" contra um alimento "cru")
      // ou palavra demais sobrando — aí já não é o mesmo alimento.
      if (s.score <= 0 || s.stateConflict || s.missing.length > MAX_MISSING) {
        return { candidate: c, score: 0, threshold: Infinity, missing: s.missing };
      }
      // O NÚCLEO ("arroz" em "arroz parboilizado") precisa casar. Sem essa trava,
      // tolerar palavra faltante deixaria "bolo de cenoura" virar cenoura crua.
      if (s.missing.length > 0 && tokens.length > 0 && s.missing.includes(tokens[0])) {
        return { candidate: c, score: 0, threshold: Infinity, missing: s.missing };
      }
      const brandHit = brandMatches(c.food.brand, tokens);
      const known = c.recent || c.personal;
      // Só o que o nome tem de SUBSTANTIVO conta como qualificador extra: o
      // preparo já foi conferido como filtro e formato não diferencia alimento.
      const nameTokens = matchTokens(c.food.namePt ?? c.food.name).core;
      // Alimento que ele já usou não é punido por nome comprido — o pool de
      // conhecidos vem ordenado do mais recente para o mais antigo, e o sort é
      // estável, então empate resolve pelo último usado.
      const extra = brandHit || known ? 0 : Math.min(MAX_EXTRA_PENALTY, Math.max(0, nameTokens.length - tokens.length) * EXTRA_TOKEN_PENALTY);
      const score =
        s.score +
        (c.recent ? RECENT_BONUS : 0) +
        (c.personal ? PERSONAL_BONUS : 0) +
        (brandHit ? BRAND_BONUS : 0) -
        extra -
        s.missing.length * MISSING_TOKEN_PENALTY;
      return { candidate: c, score, threshold: known ? MIN_SCORE_KNOWN : MIN_SCORE_CATALOG, missing: s.missing };
    })
    .filter((s) => s.score >= s.threshold)
    // Conhecido vence catálogo, mesmo com score menor: se ele já usou aquele
    // alimento, é quase certo que é dele que está falando. Sem isso, "requeijão
    // cremoso" trocava o Light Qualitá que ele escaneou por um homônimo exato
    // do catálogo global.
    .sort((a, b) => {
      const known = (c: Candidate) => (c.recent || c.personal ? 1 : 0);
      const byKnown = known(b.candidate) - known(a.candidate);
      return byKnown !== 0 ? byKnown : b.score - a.score;
    });

  // O primeiro que ESCALA vence: um produto cadastrado por "porção" não serve
  // para "20g", então o próximo candidato (genérico em gramas) assume.
  for (const s of scored) {
    if (s.missing.length > 0 && !(await missingIsHarmless(s.missing))) continue;
    const scale = scaleFor(s.candidate.food, qty, unit);
    if (scale) return { candidate: s.candidate, scale };
  }
  return null;
}

// ─────────────────────────────── Resolução ───────────────────────────────

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Texto do item para a IA, com a quantidade preservada. Medida caseira mantém a
 * palavra original ("1 prato de salada") — forçar "g" fazia a IA estimar 1 grama.
 */
function describeForAi(name: string, qty: number | null, unit: string | null, rawUnit?: string | null): string {
  if (qty === null) return name;
  if (unit === "g" || unit === "ml") return `${formatPortion(qty, unit)} de ${name}`;
  const label = (rawUnit ?? "").trim() || unit;
  return label ? `${qty} ${label} de ${name}` : `${qty} ${name}`;
}

/** Peso em g/ml dentro de uma porção descrita pela IA ("5 unidades (~500g)" → 500). */
const AI_WEIGHT_RE = /(\d+(?:[.,]\d+)?)\s*(g|ml)\b/i;

function weightFromPortion(portion: string | null | undefined): number | null {
  if (!portion) return null;
  const m = AI_WEIGHT_RE.exec(normalizeText(portion));
  if (!m) return null;
  const n = parseFloat(m[1].replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Um item que na verdade é uma LISTA vira vários ("arroz, feijão e frango" → 3).
 * O planejador quase sempre separa, mas quando ele manda tudo numa string só o
 * match morre na largada: nenhum alimento da biblioteca se chama "arroz, feijão
 * e frango", então a refeição inteira caía na IA.
 *
 * Duas travas contra quebrar o que não é lista: só entra item SEM quantidade
 * própria (ela não teria como ser repartida) e nenhum pedaço pode ser palavra de
 * preparo/formato — é o que distingue "arroz, feijão e frango" de um nome no
 * estilo da TACO ("Frango, peito, cru"), que nunca deve ser fatiado.
 */
export function expandCompositeInputs(inputs: MealItemInput[]): MealItemInput[] {
  const out: MealItemInput[] = [];
  for (const input of inputs) {
    const name = (input.name ?? "").trim();
    const splittable = input.quantity == null && /,| e /i.test(name);
    const parts = splittable ? name.split(/\s*,\s*|\s+e\s+/i).map((p) => p.trim()).filter((p) => p.length >= 2) : [];
    const isList = parts.length >= 2 && parts.every((p) => queryTokens(p).length > 0 && !isNoiseOnly(p));
    if (!isList) {
      out.push(input);
      continue;
    }
    for (const part of parts) out.push({ name: part, quantity: null, unit: null });
  }
  return out;
}

/**
 * Resolve os itens de uma refeição contra a biblioteca do usuário e devolve
 * macros + procedência. `dryRun` não grava FoodUsage (harness de teste).
 */
export async function resolveMealItems(
  userId: string,
  rawInputs: MealItemInput[],
  opts: { dryRun?: boolean; locale?: Locale } = {},
): Promise<ResolveMealResult> {
  const locale = opts.locale ?? defaultLocale;
  const inputs = expandCompositeInputs(rawInputs);
  const resolved: Array<ResolvedMealItem | null> = [];
  // `weigh`: o alimento É da biblioteca, só falta saber quanto pesa a porção
  // caseira ("5 medalhões"). A IA responde o peso; os macros continuam vindo da
  // tabela real do alimento.
  const pending: Array<{ index: number; text: string; weigh?: { candidate: Candidate; qty: number; label: string } }> = [];
  const usedFoodIds: string[] = [];
  // Recentes + pessoais são os mesmos para todos os itens da refeição: carrega
  // uma vez só (senão são 2 queries extras por item).
  const known = await loadKnownFoods(userId);

  for (const [index, input] of inputs.entries()) {
    const name = (input.name ?? "").trim();
    if (!name) {
      resolved.push(null);
      continue;
    }
    // Quantidade explícita do chamador vence; senão tenta extrair do próprio nome
    // ("20g de torrada"), que é como o texto costuma chegar.
    const fromName = parseQuantity(name);
    const nutrientOnly = mentionsNutrientQuantity(name);
    let qty = nutrientOnly ? null : typeof input.quantity === "number" && input.quantity > 0 ? input.quantity : fromName.qty;
    let unit = nutrientOnly ? null : normalizeUnit(input.unit) ?? fromName.unit;
    if (unit === "kg" || unit === "l") {
      if (qty !== null) qty = qty * 1000;
      unit = unit === "kg" ? "g" : "ml";
    }
    const cleanName = stripQuantity(name);

    // Com quantidade de nutriente ("20g de proteína"), a biblioteca não ajuda:
    // sem saber a dose do produto, o match cairia na porção do rótulo (100g de
    // whey = 3× o que foi tomado). O estimador usa o número como âncora.
    const match = nutrientOnly ? null : await matchFood(userId, { ...input, name: cleanName }, qty, unit, known);
    if (!match) {
      resolved.push(null);
      // Com nutriente citado, o texto vai íntegro ("hydro protein de 20g de
      // proteína") — é a âncora numérica que o estimador precisa.
      pending.push({ index, text: nutrientOnly ? name : describeForAi(cleanName, qty, unit, input.unit) });
      continue;
    }

    // Achou o alimento, falta o peso da porção caseira: a IA estima só quanto
    // pesa e a tabela do alimento faz o resto (o filé mignon continua sendo o
    // Swift de 280 kcal/100g, não um chute de carne genérica).
    if (match.scale.kind === "needs-weight") {
      resolved.push(null);
      pending.push({
        index,
        text: describeForAi(cleanName, qty, unit, input.unit),
        weigh: { candidate: match.candidate, qty: qty ?? 1, label: (input.unit ?? "").trim() || unit || "un" },
      });
      continue;
    }

    const { food } = match.candidate;
    const f = match.scale.factor;
    resolved.push({
      name: [resolveFoodName(food, locale), food.brand].filter(Boolean).join(" · "),
      portion: match.scale.portion,
      caloriesKcal: Math.round(food.caloriesKcal * f),
      proteinG: round1(food.proteinG * f),
      carbsG: round1(food.carbsG * f),
      fatG: round1(food.fatG * f),
      foodId: food.id,
      origin: match.candidate.recent ? "recent" : match.candidate.personal ? "personal" : "catalog",
    });
    usedFoodIds.push(food.id);
  }

  // Resíduo → uma única chamada à IA com as quantidades preservadas.
  let suggestedQuality: ResolveMealResult["suggestedQuality"] = null;
  if (pending.length > 0) {
    try {
      const { result } = await estimateFromText(pending.map((p) => p.text).join(", "));
      suggestedQuality = result.suggestedQuality;
      const aiItems: ResolvedMealItem[] = result.items.map((it) => ({
        name: it.name,
        portion: it.estimatedPortion || null,
        caloriesKcal: it.caloriesKcal ?? null,
        proteinG: it.macros?.proteinG ?? null,
        carbsG: it.macros?.carbsG ?? null,
        fatG: it.macros?.fatG ?? null,
        foodId: null,
        origin: "ai" as const,
      }));
      // A IA pode desdobrar/juntar itens: os primeiros voltam para os slots
      // pendentes (preservando a ordem) e o excedente entra no fim.
      for (const [i, p] of pending.entries()) {
        const aiItem = aiItems[i];
        if (!aiItem) continue;
        // Item que só esperava o PESO: troca as calorias estimadas pelas da
        // tabela do alimento. Se a IA não devolveu peso legível, fica a
        // estimativa dela — melhor um número aproximado do que nenhum.
        const grams = p.weigh ? weightFromPortion(aiItem.portion) : null;
        if (p.weigh && grams !== null) {
          const { food } = p.weigh.candidate;
          const base = food.portionQty > 0 ? food.portionQty : 100;
          const f = grams / base;
          resolved[p.index] = {
            name: [resolveFoodName(food, locale), food.brand].filter(Boolean).join(" · "),
            portion: `${p.weigh.qty} ${p.weigh.label} (~${Math.round(grams)}${normalizeUnit(food.unit) === "ml" ? "ml" : "g"})`,
            caloriesKcal: Math.round(food.caloriesKcal * f),
            proteinG: round1(food.proteinG * f),
            carbsG: round1(food.carbsG * f),
            fatG: round1(food.fatG * f),
            foodId: food.id,
            origin: p.weigh.candidate.recent ? "recent" : p.weigh.candidate.personal ? "personal" : "catalog",
          };
          usedFoodIds.push(food.id);
          continue;
        }
        resolved[p.index] = aiItem;
      }
      for (const extra of aiItems.slice(pending.length)) resolved.push(extra);
    } catch (err) {
      console.error("[resolveMealItems] estimateFromText falhou:", err instanceof Error ? err.message : err);
    }
  }

  const items = resolved.filter((r): r is ResolvedMealItem => r !== null);

  if (usedFoodIds.length > 0 && !opts.dryRun) {
    await Promise.all(
      usedFoodIds.map((foodId) =>
        prisma.foodUsage
          .upsert({
            where: { userId_foodId: { userId, foodId } },
            create: { userId, foodId },
            update: { useCount: { increment: 1 }, lastUsedAt: new Date() },
          })
          .catch(() => undefined),
      ),
    );
  }

  return {
    items,
    totals: {
      caloriesKcal: Math.round(items.reduce((s, i) => s + (i.caloriesKcal ?? 0), 0)),
      proteinG: round1(items.reduce((s, i) => s + (i.proteinG ?? 0), 0)),
      carbsG: round1(items.reduce((s, i) => s + (i.carbsG ?? 0), 0)),
      fatG: round1(items.reduce((s, i) => s + (i.fatG ?? 0), 0)),
    },
    suggestedQuality,
    usedAi: pending.length > 0,
  };
}
