"use client";

/**
 * Carteira de investimentos — conferência.
 *
 * A tela existe para o número poder ser CONFERIDO, não só admirado. Por isso os
 * avisos vêm antes da tabela: patrimônio parcial, cotação velha, nota que não
 * fechou e venda sem custo mudam o que os números significam, e escondê-los
 * transformaria a tela num relatório bonito e errado.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, RefreshCw, Upload, AlertTriangle, TrendingUp, TrendingDown } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { NoteUploadModal } from "@/components/finance/note-upload-modal";

/**
 * Formatador local, como nos demais componentes de finanças. Não importar de
 * `lib/finance/currency`: aquele módulo importa o Prisma, e trazê-lo para um
 * client component arrastaria o cliente de banco para o bundle do navegador.
 */
function formatCurrency(value: number, currency: string): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: currency || "BRL",
    minimumFractionDigits: 2,
  }).format(value);
}

interface Position {
  id: string;
  rawTicker: string;
  ticker: string | null;
  assetClass: string;
  assetClassLabel: string;
  color: string;
  product: string | null;
  quantity: number;
  avgPrice: number;
  investedAmount: number;
  realizedPnl: number;
  incomeReceived: number;
  lastPrice: number | null;
  lastPriceDate: string | null;
  priceStale: boolean;
  marketValue: number | null;
  value: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPercent: number | null;
  closedAt: string | null;
  open: boolean;
}

/** Um papel cuja venda não tem lastro de compra entre as notas importadas. */
interface CostBasisGap {
  label: string;
  date: string;
  missingQuantity: number;
}

interface PortfolioResponse {
  syncedAt: string | null;
  asOf: string | null;
  lastError: string | null;
  missingCostBasis: boolean;
  costBasisGaps?: CostBasisGap[];
  currency: string;
  totals: {
    total: number;
    invested: number;
    profit: number | null;
    profitPercent: number | null;
    realizedPnl: number;
    incomeReceived: number;
    marketValueComplete: boolean;
    unpricedPositions: number;
    stalePositions: number;
    openPositions: number;
    importedNotes: number;
    notesWithDivergence?: number;
    notesNeedingReview: number;
  };
  positions: Position[];
}

export function CarteiraClient() {
  const t = useTranslations("investments");
  const locale = useLocale();
  const [data, setData] = useState<PortfolioResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [showClosed, setShowClosed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/finance/investments/positions");
      if (res.ok) setData(await res.json());
    } catch {
      // Mantém o retrato anterior na tela: um blip de rede não deve apagar
      // números que já estavam certos.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    try {
      await fetch("/api/finance/investments/sync", { method: "POST" });
      await load();
    } finally {
      setRefreshing(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10">
        <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3">
          <DotSpinner size="lg" />
          <p className="text-sm text-zinc-500">{t("page.loading")}</p>
        </div>
      </main>
    );
  }

  const totals = data?.totals;
  const positions = data?.positions ?? [];
  const currency = data?.currency ?? "BRL";
  const visible = showClosed ? positions : positions.filter((p) => p.open);
  const closedCount = positions.length - positions.filter((p) => p.open).length;

  const warnings: string[] = [];
  if (data?.lastError) warnings.push(t("warnings.syncFailed"));
  if (totals && !totals.marketValueComplete && totals.unpricedPositions > 0) {
    warnings.push(t("warnings.partialTotal", { count: totals.unpricedPositions }));
  }
  if (totals && totals.stalePositions > 0) {
    warnings.push(t("warnings.stale", { count: totals.stalePositions }));
  }
  if (totals && totals.notesNeedingReview > 0) {
    warnings.push(t("warnings.needsReview", { count: totals.notesNeedingReview }));
  }
  // Divergência é ressalva sobre número que ESTÁ na carteira — não é o mesmo
  // que nota de fora, e por isso é uma frase própria e não um sinônimo.
  if (totals?.notesWithDivergence) {
    warnings.push(t("warnings.divergence", { count: totals.notesWithDivergence }));
  }
  if (data?.missingCostBasis) warnings.push(t("warnings.missingCostBasis"));

  const gaps = data?.costBasisGaps ?? [];
  const GAPS_VISIBLE = 6;

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/finance"
            className="rounded-lg p-1.5 text-zinc-500 transition-colors hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={t("page.back")}
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl font-semibold text-zinc-100">{t("page.title")}</h1>
            <p className="text-xs text-zinc-500">{t("page.subtitle")}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={refresh}
            disabled={refreshing}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700 px-3 py-2 text-xs font-medium text-zinc-300 transition-colors hover:bg-zinc-800/60 disabled:opacity-40"
          >
            <RefreshCw size={14} className={refreshing ? "animate-spin" : ""} />
            {refreshing ? t("page.refreshing") : t("page.refresh")}
          </button>
          <button
            onClick={() => setUploadOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-violet-600 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-violet-500"
          >
            <Upload size={14} />
            {t("empty.cta")}
          </button>
        </div>
      </div>

      {/* Antes de tudo, inclusive do estado vazio: quando o sincronismo falha e
          não há posições, "nenhuma posição" seria uma afirmação que ninguém
          verificou. A ressalva vem antes do número, não depois. */}
      {warnings.length > 0 && (
        <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <div className="mb-2 flex items-center gap-2">
            <AlertTriangle size={15} className="text-amber-400" />
            <h3 className="text-xs font-semibold text-amber-300">{t("warnings.title")}</h3>
          </div>
          <ul className="space-y-1.5">
            {warnings.map((w, i) => (
              <li key={i} className="text-xs leading-relaxed text-amber-100/70">
                {w}
              </li>
            ))}
          </ul>

          {/* Onde falta lastro, por papel e por dia. O aviso genérico dizia que
              algo faltava sem dizer o quê — e aviso que não aponta para uma ação
              é aviso que se aprende a ignorar. */}
          {gaps.length > 0 && (
            <div className="mt-3 border-t border-amber-500/20 pt-3">
              <p className="mb-2 text-[11px] font-medium text-amber-200/80">
                {t("warnings.gapsTitle")}
              </p>
              <ul className="space-y-1">
                {gaps.slice(0, GAPS_VISIBLE).map((g, i) => (
                  <li
                    key={`${g.label}-${g.date}-${i}`}
                    className="flex items-baseline justify-between gap-3 text-[11px] text-amber-100/60"
                  >
                    <span className="min-w-0 truncate">{g.label}</span>
                    <span className="shrink-0 tabular-nums text-amber-100/45">
                      {t("warnings.gapItem", {
                        quantity: formatQuantity(g.missingQuantity),
                        date: formatDate(g.date),
                      })}
                    </span>
                  </li>
                ))}
              </ul>
              {gaps.length > GAPS_VISIBLE && (
                <p className="mt-1.5 text-[11px] text-amber-100/40">
                  {t("warnings.gapsMore", { count: gaps.length - GAPS_VISIBLE })}
                </p>
              )}
              <p className="mt-2 text-[11px] leading-relaxed text-amber-100/50">
                {t("warnings.gapsHint")}
              </p>
            </div>
          )}
        </div>
      )}

      {positions.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-10 text-center">
          <h2 className="text-base font-semibold text-zinc-200">{t("empty.title")}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-400">
            {t("empty.desc")}
          </p>
          <button
            onClick={() => setUploadOpen(true)}
            className="mt-5 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500"
          >
            {t("empty.cta")}
          </button>
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <SummaryCard
              label={t("totals.patrimony")}
              value={formatCurrency(totals?.total ?? 0, currency)}
              accent="border-l-violet-500"
              // O rótulo "a custo" é a única pista de que o total mistura duas
              // réguas. Sem ele, o número parece 100% marcado a mercado.
              hint={
                totals && totals.unpricedPositions > 0
                  ? t("warnings.partialTotal", { count: totals.unpricedPositions })
                  : data?.asOf
                    ? t("page.asOf", { date: formatDate(data.asOf) })
                    : undefined
              }
            />
            <SummaryCard
              label={t("totals.invested")}
              value={formatCurrency(totals?.invested ?? 0, currency)}
              accent="border-l-zinc-600"
            />
            <SummaryCard
              label={t("totals.result")}
              value={
                totals?.profit === null || totals?.profit === undefined
                  ? "—"
                  : formatCurrency(totals.profit, currency)
              }
              accent={
                (totals?.profit ?? 0) >= 0 ? "border-l-emerald-500" : "border-l-red-500"
              }
              tone={(totals?.profit ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}
              hint={
                totals?.profitPercent !== null && totals?.profitPercent !== undefined
                  ? formatPercent(totals.profitPercent)
                  : undefined
              }
            />
            <SummaryCard
              label={t("totals.realized")}
              value={formatCurrency(totals?.realizedPnl ?? 0, currency)}
              accent="border-l-cyan-500"
              hint={
                totals
                  ? t("totals.notes", { count: totals.importedNotes })
                  : undefined
              }
            />
          </div>

          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/30">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-zinc-800 text-left text-[11px] uppercase tracking-wide text-zinc-500">
                    <th className="px-4 py-3 font-medium">{t("table.asset")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("table.quantity")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("table.avgPrice")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("table.price")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("table.value")}</th>
                    <th className="px-4 py-3 text-right font-medium">{t("table.result")}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr
                      key={p.id}
                      className="border-b border-zinc-800/50 last:border-0 hover:bg-zinc-800/20"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            aria-hidden
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: p.color }}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-zinc-200">
                              {p.ticker || p.rawTicker}
                            </p>
                            <p className="truncate text-[11px] text-zinc-500">
                              {p.ticker ? p.rawTicker : p.assetClassLabel}
                              {p.closedAt && ` · ${t("table.closedOn", { date: formatDate(p.closedAt) })}`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-zinc-300">
                        {p.open ? formatQuantity(p.quantity) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-zinc-400">
                        {p.open ? formatCurrency(p.avgPrice, currency) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {p.lastPrice === null ? (
                          <span className="text-[11px] text-amber-400/80">{t("table.noPrice")}</span>
                        ) : (
                          <div>
                            <span className="text-zinc-300">
                              {formatCurrency(p.lastPrice, currency)}
                            </span>
                            {/* Preço velho apresentado como o de hoje faz a
                                carteira mentir — a data vai junto, sempre. */}
                            {p.priceStale && p.lastPriceDate && (
                              <p className="text-[10px] text-amber-400/70">
                                {t("table.stale", { date: formatDate(p.lastPriceDate) })}
                              </p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-zinc-200">
                        {p.value === null ? (
                          "—"
                        ) : (
                          <div>
                            {formatCurrency(p.value, currency)}
                            {p.marketValue === null && (
                              <p className="text-[10px] text-amber-400/70">{t("table.atCost")}</p>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <ResultCell
                          open={p.open}
                          pnl={p.unrealizedPnl}
                          percent={p.unrealizedPnlPercent}
                          realized={p.realizedPnl}
                          currency={currency}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {closedCount > 0 && (
              <button
                onClick={() => setShowClosed((v) => !v)}
                className="w-full border-t border-zinc-800/70 px-4 py-2.5 text-[11px] text-zinc-500 transition-colors hover:bg-zinc-800/30 hover:text-zinc-300"
              >
                {showClosed ? t("table.hideClosed") : t("table.showClosed")}
              </button>
            )}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-zinc-600">
            {t("warnings.onlyEquities")}
            {data?.syncedAt &&
              ` · ${t("page.syncedAt", { date: formatDateTime(data.syncedAt, locale) })}`}
          </p>
        </>
      )}

      {uploadOpen && (
        <NoteUploadModal onClose={() => setUploadOpen(false)} onImported={load} />
      )}
    </main>
  );
}

function SummaryCard({
  label,
  value,
  accent,
  tone = "text-zinc-100",
  hint,
}: {
  label: string;
  value: string;
  accent: string;
  tone?: string;
  hint?: string;
}) {
  return (
    <div className={`rounded-2xl border border-l-4 border-zinc-800 ${accent} bg-zinc-900/30 p-3.5`}>
      <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-1 text-[10px] leading-relaxed text-zinc-500">{hint}</p>}
    </div>
  );
}

function ResultCell({
  open,
  pnl,
  percent,
  realized,
  currency,
}: {
  open: boolean;
  pnl: number | null;
  percent: number | null;
  realized: number;
  currency: string;
}) {
  // Posição encerrada não tem resultado em aberto — tem histórico. Mostrar o
  // realizado aqui é o que impede o lucro de sumir da tela no dia da venda.
  if (!open) {
    if (realized === 0) return <span className="text-zinc-600">—</span>;
    return (
      <span className={realized >= 0 ? "text-emerald-400/70" : "text-red-400/70"}>
        {formatCurrency(realized, currency)}
      </span>
    );
  }
  if (pnl === null) return <span className="text-zinc-600">—</span>;

  const positive = pnl >= 0;
  return (
    <div className={positive ? "text-emerald-400" : "text-red-400"}>
      <div className="flex items-center justify-end gap-1">
        {positive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
        {formatCurrency(pnl, currency)}
      </div>
      {percent !== null && <p className="text-[10px] opacity-70">{formatPercent(percent)}</p>}
    </div>
  );
}

/** "2026-08-13" → "13/08/2026". Sem `new Date()`: a string já é dia-calendário,
 *  e converter para Date a reinterpretaria em UTC, mostrando o dia anterior. */
function formatDate(ymd: string): string {
  const [y, m, d] = ymd.split("-");
  return d && m && y ? `${d}/${m}/${y}` : ymd;
}

function formatDateTime(iso: string, locale: string): string {
  return new Date(iso).toLocaleString(locale, { dateStyle: "short", timeStyle: "short" });
}

function formatPercent(value: number): string {
  const sign = value >= 0 ? "+" : "";
  return `${sign}${value.toFixed(2).replace(".", ",")}%`;
}

/** Quantidade de papel é inteira na prática, mas fração existe em fundo. */
function formatQuantity(value: number): string {
  return Number.isInteger(value)
    ? String(value)
    : value.toFixed(8).replace(/0+$/, "").replace(/\.$/, "");
}
