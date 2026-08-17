/**
 * `GET /api/finance/investments/positions` — detalhe da carteira para a tela web.
 *
 * Difere de `/api/finance/investments` de propósito: aquela serve o contrato
 * fixo do app (total, lucro, fatias); esta serve a conferência — posição a
 * posição, com os avisos que decidem se o número pode ser lido como verdade.
 *
 * Os quatro avisos não são detalhe de canto: papel sem cotação, preço velho,
 * total parcial e nota aguardando revisão são estados que o backend produz de
 * verdade e que a tela é obrigada a mostrar.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAuth, serverError } from "@/lib/api-helpers";
import { investmentsEnabledFor } from "@/lib/feature-flags";
import { finCoreConfigured } from "@/lib/fin-core-client";
import { pickLocale } from "@/lib/locale";
import {
  assetClassColor,
  assetClassLabel,
  computeTotals,
  costBasisGaps,
  hasMissingCostBasis,
  isOpen,
  parseFoldWarnings,
  positionValue,
  readPortfolio,
} from "@/lib/investments";

export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  if (!investmentsEnabledFor(authed.session.user.email) || !finCoreConfigured()) {
    return NextResponse.json(
      { error: "Carteira de investimentos indisponível.", code: "INVESTMENTS_DISABLED" },
      { status: 503 },
    );
  }

  try {
    const { state, positions } = await readPortfolio(authed.session.user.id);
    const totals = computeTotals(positions);
    const locale = pickLocale(request.headers.get("accept-language"));

    return NextResponse.json({
      // `null` distingue "nunca sincronizou" de "sincronizou e está vazio" — as
      // duas situações dariam zero posições, e significam coisas opostas.
      syncedAt: state?.syncedAt?.toISOString() ?? null,
      asOf: state?.asOf ?? null,
      lastError: state?.lastError ?? null,
      // ⚠️ Enquanto `missingCostBasis` for true, o lucro realizado está INFLADO:
      // houve venda sem a nota de compra correspondente, e o fold assumiu custo
      // zero para o excedente. A tela é obrigada a dizer isso.
      missingCostBasis: hasMissingCostBasis(state),
      // Os descasamentos agrupados por papel e dia — o aviso genérico dizia que
      // ALGO faltava sem dizer o quê, e um aviso que não aponta para uma ação é
      // um aviso que o usuário aprende a ignorar.
      costBasisGaps: costBasisGaps(state),
      warnings: parseFoldWarnings(state),
      currency: positions[0]?.currency ?? "BRL",
      totals: {
        ...totals,
        marketValueComplete: state?.marketValueComplete ?? true,
        pricedPositions: state?.pricedPositions ?? 0,
        unpricedPositions: state?.unpricedPositions ?? 0,
        stalePositions: state?.stalePositions ?? 0,
        openPositions: positions.filter(isOpen).length,
        importedNotes: state?.importedNotes ?? 0,
        notesWithDivergence: state?.notesWithDivergence ?? 0,
        notesNeedingReview: state?.notesNeedingReview ?? 0,
      },
      positions: positions.map((p) => ({
        id: p.id,
        rawTicker: p.rawTicker,
        ticker: p.ticker,
        isin: p.isin,
        assetClass: p.assetClass,
        // Rótulo traduzido vem pronto do backend: a fonte única do catálogo de
        // classes é o servidor, e a tela só renderiza.
        assetClassLabel: assetClassLabel(p.assetClass, locale),
        color: assetClassColor(p.assetClass),
        product: p.product,
        broker: p.broker,
        quantity: p.quantity,
        avgPrice: p.avgPrice,
        investedAmount: p.investedAmount,
        realizedPnl: p.realizedPnl,
        incomeReceived: p.incomeReceived,
        // ⚠️ `null` sinaliza "sem cotação" e a tela precisa dizer isso em
        // palavras. Zero aqui seria lido como "não vale nada".
        lastPrice: p.lastPrice,
        lastPriceDate: p.lastPriceDate,
        priceStale: p.priceStale,
        marketValue: p.marketValue,
        // Quanto esta posição pesa no patrimônio: mercado se houver preço,
        // custo se não houver. É o mesmo critério do total.
        value: isOpen(p) ? positionValue(p) : null,
        unrealizedPnl: p.marketValue === null ? null : p.marketValue - p.investedAmount,
        unrealizedPnlPercent:
          p.marketValue === null || p.investedAmount === 0
            ? null
            : ((p.marketValue - p.investedAmount) / p.investedAmount) * 100,
        closedAt: p.closedAt,
        open: isOpen(p),
      })),
    });
  } catch (error) {
    return serverError("load investment positions", error);
  }
}
