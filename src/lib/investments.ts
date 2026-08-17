/**
 * Carteira de investimentos — domínio do BFF.
 *
 * Faz três coisas, e só elas:
 *   1. sincroniza o cache local a partir do fin-core (`syncPortfolio`);
 *   2. lê o cache (`readPortfolio`);
 *   3. monta o payload que o app iOS espera (`buildAppPayload`).
 *
 * A regra que atravessa o arquivo inteiro: **um número que não existe é `null`,
 * nunca `0`**. Zero é um valor legítimo ("esta posição vale zero") e o cliente
 * o desenha como tal — "▲0%" numa fatia, R$ 0,00 num papel. Confundir os dois é
 * como uma carteira mente sem ninguém perceber.
 */

import { prisma } from "@/lib/db";
import type { Locale } from "@/lib/locale";
import {
  ensureSubject,
  getPositions,
  rebuildPositions,
  refreshValuation,
  type FinCorePosition,
  type FoldWarning,
} from "@/lib/fin-core-client";
import type { InvestmentPortfolioSync, InvestmentPosition } from "@prisma/client";

// ---------------------------------------------------------------------------
// Classes de ativo
// ---------------------------------------------------------------------------

/**
 * Chaves estáveis vindas do fin-core. Não vão cruas para o cliente: o app não
 * tem catálogo de classes de ativo, então o rótulo traduzido é responsabilidade
 * do backend (é isso que o `Accept-Language` da requisição decide).
 *
 * Os rótulos moram aqui, e não no JSON de i18n, de propósito: esta é a fonte
 * única, consumida tanto pelo app quanto pela tela web (que renderiza o que a
 * API mandar). Dois catálogos divergiriam no primeiro papel novo.
 */
export const ASSET_CLASS_ORDER = ["acao", "fii", "fundo", "bdr", "outro"] as const;

export type AssetClass = (typeof ASSET_CLASS_ORDER)[number];

const ASSET_CLASS_LABELS: Record<AssetClass, Record<Locale, { one: string; many: string }>> = {
  acao: {
    pt: { one: "Ação", many: "Ações" },
    en: { one: "Stock", many: "Stocks" },
    es: { one: "Acción", many: "Acciones" },
  },
  fii: {
    pt: { one: "Fundo imobiliário", many: "Fundos imobiliários" },
    en: { one: "REIT", many: "REITs" },
    es: { one: "Fondo inmobiliario", many: "Fondos inmobiliarios" },
  },
  fundo: {
    pt: { one: "Fundo", many: "Fundos" },
    en: { one: "Fund", many: "Funds" },
    es: { one: "Fondo", many: "Fondos" },
  },
  bdr: {
    pt: { one: "BDR", many: "BDRs" },
    en: { one: "BDR", many: "BDRs" },
    es: { one: "BDR", many: "BDRs" },
  },
  outro: {
    pt: { one: "Outro", many: "Outros" },
    en: { one: "Other", many: "Others" },
    es: { one: "Otro", many: "Otros" },
  },
};

/** Nome do recorte em si ("Classe"), usado no cabeçalho da aba e em "Total • 3 Classes". */
const BREAKDOWN_CLASS_LABEL: Record<Locale, { one: string; many: string }> = {
  pt: { one: "Classe", many: "Classes" },
  en: { one: "Class", many: "Classes" },
  es: { one: "Clase", many: "Clases" },
};

/** Cor por classe. O app aceita hex; ausente, ele usa a paleta determinística dele. */
const ASSET_CLASS_COLORS: Record<AssetClass, string> = {
  acao: "#8B5CF6",
  fii: "#06B6D4",
  fundo: "#10B981",
  bdr: "#F59E0B",
  outro: "#71717A",
};

function asAssetClass(key: string): AssetClass {
  return (ASSET_CLASS_ORDER as readonly string[]).includes(key) ? (key as AssetClass) : "outro";
}

export function assetClassLabel(key: string, locale: Locale, plural = false): string {
  const entry = ASSET_CLASS_LABELS[asAssetClass(key)][locale];
  return plural ? entry.many : entry.one;
}

export function assetClassColor(key: string): string {
  return ASSET_CLASS_COLORS[asAssetClass(key)];
}

// ---------------------------------------------------------------------------
// Sincronização
// ---------------------------------------------------------------------------

export interface SyncOutcome {
  ok: boolean;
  /** Presente mesmo em falha, quando o titular já existia. */
  subjectId?: string;
  positions?: number;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Puxa a carteira do fin-core e regrava o cache local.
 *
 * É o ÚNICO lugar que escreve nas duas tabelas. O cache é derivado, então o
 * caminho é apagar tudo do usuário e reinserir dentro de uma transação — sem
 * upsert, sem chave natural, sem risco de sobra de uma sincronização anterior.
 *
 * Falha de rede não apaga nada: o retrato anterior continua servível, e o
 * `lastError` deixa a tela dizer que o número está velho e por quê.
 */
export async function syncPortfolio(userId: string): Promise<SyncOutcome> {
  const subject = await ensureSubject(userId);
  if (!subject.ok) {
    await recordFailure(userId, subject.error.code, subject.error.message);
    return { ok: false, errorCode: subject.error.code, errorMessage: subject.error.message };
  }
  const subjectId = subject.data.id;

  // Rebuild ANTES da remarcação, e nesta ordem por dois motivos: é a única rota
  // que devolve os avisos do fold (a remarcação os descarta por dentro), e ela
  // reescreve as posições sem as colunas de preço — invertida, deixaria o
  // retrato do fin-core desmarcado.
  const rebuilt = await rebuildPositions(subjectId);
  const warnings = rebuilt.ok ? rebuilt.data.warnings : [];

  // Resolve papéis novos contra o cadastro e remarca antes de ler. Sem isso,
  // uma nota recém-importada apareceria sem cotação até o job da madrugada.
  // A falha aqui não é fatal: as posições continuam válidas, só possivelmente
  // com preço mais velho.
  await refreshValuation(subjectId);

  const result = await getPositions(subjectId);
  if (!result.ok) {
    await recordFailure(userId, result.error.code, result.error.message, subjectId);
    return {
      ok: false,
      subjectId,
      errorCode: result.error.code,
      errorMessage: result.error.message,
    };
  }

  const { positions, totals, asOf, currency } = result.data;
  const syncedAt = new Date();

  await prisma.$transaction(async (tx) => {
    await tx.investmentPosition.deleteMany({ where: { userId } });

    if (positions.length > 0) {
      await tx.investmentPosition.createMany({
        data: positions.map((p: FinCorePosition) => ({
          userId,
          rawTicker: p.rawTicker,
          ticker: p.ticker,
          isin: p.isin,
          assetClass: p.assetClass,
          product: p.product,
          broker: p.broker,
          currency: p.currency || currency || "BRL",
          quantity: p.quantity,
          avgPrice: p.avgPrice,
          investedAmount: p.investedAmount,
          realizedPnl: p.realizedPnl,
          incomeReceived: p.incomeReceived,
          lastPrice: p.lastPrice,
          lastPriceDate: p.lastPriceDate,
          priceStale: p.priceStale,
          priceSource: p.priceSource,
          marketValue: p.marketValue,
          closedAt: p.closedAt,
          asOf,
          syncedAt,
          updatedAt: syncedAt,
        })),
      });
    }

    const state = {
      subjectId,
      asOf,
      syncedAt,
      marketValueComplete: totals.marketValueComplete,
      pricedPositions: totals.pricedPositions,
      unpricedPositions: totals.unpricedPositions,
      stalePositions: totals.stalePositions,
      openPositions: totals.openPositions,
      importedNotes: totals.importedNotes,
      notesNeedingReview: totals.notesNeedingReview,
      notesWithDivergence: totals.notesWithDivergence ?? 0,
      // Sempre reescrito: quando a nota que faltava chegar, o aviso precisa
      // sumir sozinho. Guardar só quando há aviso deixaria lixo permanente.
      foldWarnings: warnings.length > 0 ? JSON.stringify(warnings) : null,
      lastError: null,
      updatedAt: syncedAt,
    };

    await tx.investmentPortfolioSync.upsert({
      where: { userId },
      create: { userId, ...state },
      update: state,
    });
  });

  return { ok: true, subjectId, positions: positions.length };
}

/**
 * Registra a falha sem destruir o retrato anterior. Se o usuário nunca
 * sincronizou, cria a linha só com o erro — é o que permite a tela distinguir
 * "nunca conectou" de "conectou e está vazio".
 */
async function recordFailure(
  userId: string,
  code: string,
  message: string,
  subjectId?: string,
): Promise<void> {
  const lastError = `${code}: ${message}`;
  const now = new Date();
  try {
    const existing = await prisma.investmentPortfolioSync.findUnique({ where: { userId } });
    if (existing) {
      await prisma.investmentPortfolioSync.update({
        where: { userId },
        data: { lastError, updatedAt: now },
      });
      return;
    }
    if (!subjectId) return; // sem titular não há o que registrar
    await prisma.investmentPortfolioSync.create({
      data: { userId, subjectId, syncedAt: now, lastError, updatedAt: now },
    });
  } catch (error) {
    console.error("[investments] falha ao registrar erro de sync", error);
  }
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

export interface PortfolioSnapshot {
  state: InvestmentPortfolioSync | null;
  positions: InvestmentPosition[];
}

export async function readPortfolio(userId: string): Promise<PortfolioSnapshot> {
  const [state, positions] = await Promise.all([
    prisma.investmentPortfolioSync.findUnique({ where: { userId } }),
    prisma.investmentPosition.findMany({
      where: { userId },
      orderBy: [{ rawTicker: "asc" }],
    }),
  ]);
  return { state, positions };
}

/**
 * Lê os avisos do fold guardados no cache.
 *
 * JSON malformado devolve lista vazia em vez de estourar: um aviso perdido é
 * ruim, mas derrubar a carteira inteira por causa dele é pior.
 */
export function parseFoldWarnings(state: InvestmentPortfolioSync | null): FoldWarning[] {
  if (!state?.foldWarnings) return [];
  try {
    const parsed = JSON.parse(state.foldWarnings);
    return Array.isArray(parsed) ? (parsed as FoldWarning[]) : [];
  } catch {
    return [];
  }
}

/**
 * Faltam notas de compra: alguma venda foi processada sem a operação de entrada
 * correspondente. Enquanto for verdade, `realizedPnl` está inflado — o fold
 * assumiu custo zero para o excedente.
 */
export function hasMissingCostBasis(state: InvestmentPortfolioSync | null): boolean {
  return parseFoldWarnings(state).some((w) => w.code === "SELL_EXCEEDS_POSITION");
}

/** Uma linha da lista de descasamentos: um papel, um dia, o que faltou. */
export interface CostBasisGap {
  /** Papel como se lê. */
  label: string;
  /** Dia da venda descoberta (YYYY-MM-DD). */
  date: string;
  /** Total que faltava em carteira, somando as vendas daquele dia. */
  missingQuantity: number;
}

/**
 * Os descasamentos, agrupados por papel e dia.
 *
 * O fold emite um aviso por OPERAÇÃO — vender 100 em cinco ordens no mesmo dia
 * gera cinco avisos idênticos, e uma lista assim é ruído, não informação. Quem
 * lê quer saber de qual papel e de qual dia falta lastro, e quanto.
 *
 * ⚠️ O que a lista NÃO faz é adivinhar a causa. Falta de nota antiga,
 * transferência de custódia, subscrição, bonificação e grupamento produzem
 * exatamente o mesmo sintoma aqui; dizer "houve um desdobramento" seria inventar
 * um fato a partir de um sintoma ambíguo. A tela expõe o descasamento e as
 * hipóteses; quem decide é o dono da carteira.
 */
export function costBasisGaps(state: InvestmentPortfolioSync | null): CostBasisGap[] {
  const porChave = new Map<string, CostBasisGap>();

  for (const w of parseFoldWarnings(state)) {
    if (w.code !== "SELL_EXCEEDS_POSITION") continue;

    // `label` só existe nos avisos gravados a partir da correção de agosto/2026;
    // antes disso sobra a chave técnica, que ao menos identifica a linha.
    const label = w.label || w.key;
    const chave = `${label}|${w.date}`;
    const atual = porChave.get(chave);

    if (atual) {
      atual.missingQuantity += w.missingQuantity ?? 0;
      continue;
    }
    porChave.set(chave, { label, date: w.date, missingQuantity: w.missingQuantity ?? 0 });
  }

  // Mais recente primeiro: é onde está a venda que o usuário lembra de ter feito.
  return [...porChave.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Posição em carteira hoje: não foi zerada e ainda tem quantidade. */
export function isOpen(p: InvestmentPosition): boolean {
  return p.closedAt === null && p.quantity > 0;
}

/**
 * Valor de uma posição aberta para efeito de patrimônio.
 *
 * ⚠️ Aqui mora a decisão de produto do "papel sem cotação": quando o papel não
 * casou com o cadastro, entra pelo CUSTO em vez de sumir do total. Mistura duas
 * réguas — preço de mercado onde existe, valor aportado onde não existe — e por
 * isso a tela é obrigada a dizer quantos papéis estão nesse regime
 * (`unpricedPositions`). A alternativa seria somar só o precificado, que
 * subestima o patrimônio em silêncio; e silêncio é pior que régua mista
 * declarada.
 */
export function positionValue(p: InvestmentPosition): number {
  return p.marketValue ?? p.investedAmount;
}

export interface PortfolioTotals {
  /** Patrimônio: mercado onde há preço, custo onde não há. */
  total: number;
  invested: number;
  profit: number | null;
  profitPercent: number | null;
  realizedPnl: number;
  incomeReceived: number;
}

export function computeTotals(positions: InvestmentPosition[]): PortfolioTotals {
  const open = positions.filter(isOpen);
  const total = open.reduce((acc, p) => acc + positionValue(p), 0);
  const invested = open.reduce((acc, p) => acc + p.investedAmount, 0);

  return {
    total,
    invested,
    // Sem base de custo não há lucro a mostrar — `null` some da UI, `0` mentiria
    // dizendo "empatou".
    profit: invested > 0 ? total - invested : null,
    profitPercent: invested > 0 ? ((total - invested) / invested) * 100 : null,
    realizedPnl: positions.reduce((acc, p) => acc + p.realizedPnl, 0),
    incomeReceived: positions.reduce((acc, p) => acc + p.incomeReceived, 0),
  };
}

// ---------------------------------------------------------------------------
// Payload do app iOS
// ---------------------------------------------------------------------------

interface AppSlice {
  id: string;
  name: string;
  amount: number;
  percent: number;
  profitPercent: number | null;
  color: string;
}

export interface AppPortfolioPayload {
  totalInvested: number;
  profit: number | null;
  profitPercent: number | null;
  updatedAt: string | null;
  breakdowns: Array<{
    id: string;
    label: string;
    labelPlural: string;
    slices: AppSlice[];
  }>;
}

/**
 * Monta o contrato que a `InvestmentPortfolioScreen` do app espera.
 *
 * Três armadilhas do spec original, todas evitadas aqui de propósito:
 *   1. todo número é `number` — o parse do cliente é `v is num ? … : null`, e
 *      uma string viraria `null` calado, zerando a tela sem erro nenhum;
 *   2. `profitPercent` é `null` (não `0`) quando não há base de custo;
 *   3. a ORDEM de `breakdowns` é a ordem das abas — o primeiro é o que abre.
 *
 * Apesar do nome, `totalInvested` é o valor ATUAL da carteira (o app o soma ao
 * saldo em conta para formar o patrimônio), não o custo aportado.
 */
export function buildAppPayload(
  snapshot: PortfolioSnapshot,
  locale: Locale,
): AppPortfolioPayload {
  const { state, positions } = snapshot;
  const totals = computeTotals(positions);
  const open = positions.filter(isOpen);

  const byClass = new Map<string, { amount: number; invested: number }>();
  for (const p of open) {
    const key = asAssetClass(p.assetClass);
    const acc = byClass.get(key) ?? { amount: 0, invested: 0 };
    acc.amount += positionValue(p);
    acc.invested += p.investedAmount;
    byClass.set(key, acc);
  }

  const slices: AppSlice[] = ASSET_CLASS_ORDER.filter((key) => byClass.has(key)).map((key) => {
    const acc = byClass.get(key)!;
    return {
      id: key,
      name: assetClassLabel(key, locale, true),
      amount: acc.amount,
      // Participação de 0 a 100 (não 0 a 1). Total zero não pode virar divisão
      // por zero: o app deriva sozinho a partir de `amount` quando vier 0.
      percent: totals.total > 0 ? (acc.amount / totals.total) * 100 : 0,
      profitPercent:
        acc.invested > 0 ? ((acc.amount - acc.invested) / acc.invested) * 100 : null,
      color: assetClassColor(key),
    };
  });

  return {
    totalInvested: totals.total,
    profit: totals.profit,
    profitPercent: totals.profitPercent,
    updatedAt: state?.syncedAt ? state.syncedAt.toISOString() : null,
    // Um recorte cujo valor não existe some inteiro, em vez de virar uma aba com
    // uma fatia "Sem categoria". Carteira vazia devolve `[]`, e o app desenha o
    // estado vazio legítimo — nunca 404, que ele leria como "backend fora do ar".
    breakdowns:
      slices.length > 0
        ? [
            {
              id: "class",
              label: BREAKDOWN_CLASS_LABEL[locale].one,
              labelPlural: BREAKDOWN_CLASS_LABEL[locale].many,
              slices,
            },
          ]
        : [],
  };
}
