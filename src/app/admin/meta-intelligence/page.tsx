"use client";

import { memo, useMemo, useState } from "react";
import { useCachedFetch } from "@/hooks/use-cached-fetch";
import {
  TrendingUp, TrendingDown, RefreshCw, Rocket, AlertTriangle, Lightbulb, ShieldAlert,
  Target, Eye, MousePointerClick, DollarSign, Repeat, Activity, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { MetaDashboard, CampaignRow, CreativeRow, AdRow, Insight, Recommendation } from "@/lib/meta-intelligence-service";

const R = (n: number | null | undefined) =>
  n == null ? "—" : `R$ ${n.toFixed(2).replace(".", ",")}`;
const Rk = (n: number) => (n >= 1000 ? `R$ ${(n / 1000).toFixed(1)}k` : R(n));
const N = (n: number) => n.toLocaleString("pt-BR");

const PRESETS: { label: string; days: number }[] = [
  { label: "7d", days: 7 },
  { label: "14d", days: 14 },
  { label: "30d", days: 30 },
  { label: "90d", days: 90 },
];

function rangeFor(days: number): { since: string; until: string } {
  const until = new Date();
  const since = new Date(until);
  since.setUTCDate(since.getUTCDate() - (days - 1));
  return { since: since.toISOString().slice(0, 10), until: until.toISOString().slice(0, 10) };
}

const LOCALE_LABEL: Record<string, string> = { pt: "🇧🇷 PT", es: "🇪🇸 ES", en: "🇺🇸 EN" };

// ----- componentes pequenos ---------------------------------------------------

const SEV_STYLE = {
  critical: { ring: "border-red-500/40 bg-red-500/5", icon: ShieldAlert, color: "text-red-400" },
  opportunity: { ring: "border-emerald-500/40 bg-emerald-500/5", icon: Rocket, color: "text-emerald-400" },
  warning: { ring: "border-amber-500/40 bg-amber-500/5", icon: AlertTriangle, color: "text-amber-400" },
  info: { ring: "border-sky-500/30 bg-sky-500/5", icon: Lightbulb, color: "text-sky-400" },
} as const;

const InsightCard = memo(function InsightCard({ i }: { i: Insight }) {
  const s = SEV_STYLE[i.severity];
  const Icon = s.icon;
  return (
    <div className={cn("rounded-xl border p-4 flex gap-3", s.ring)}>
      <Icon size={18} className={cn("mt-0.5 shrink-0", s.color)} />
      <div className="min-w-0">
        <p className="text-sm font-semibold text-white">{i.title}</p>
        <p className="text-xs text-[#8A8F98] mt-0.5">{i.detail}</p>
        <p className={cn("text-xs mt-1.5 font-medium flex items-center gap-1", s.color)}>
          <ChevronRight size={12} /> {i.action}
        </p>
      </div>
    </div>
  );
});

function KpiCard({
  icon: Icon, label, value, sub, trendPct, invertTrend,
}: {
  icon: typeof Eye; label: string; value: string; sub?: string;
  trendPct?: number | null; invertTrend?: boolean;
}) {
  // invertTrend: para CAC/CPM, subir é ruim (vermelho).
  const good = trendPct == null ? null : invertTrend ? trendPct < 0 : trendPct > 0;
  return (
    <div className="bg-[#0F172A] border border-slate-800/60 rounded-xl p-4">
      <div className="flex items-center gap-2 text-[#8A8F98] text-xs mb-1.5">
        <Icon size={14} className="text-primary-400" />
        {label}
      </div>
      <div className="text-xl font-bold text-white">{value}</div>
      <div className="flex items-center gap-2 mt-1">
        {sub && <span className="text-[11px] text-[#8A8F98]">{sub}</span>}
        {trendPct != null && (
          <span
            className={cn(
              "text-[11px] font-semibold flex items-center gap-0.5 px-1 rounded",
              good ? "text-emerald-400 bg-emerald-500/10" : "text-red-400 bg-red-500/10",
            )}
          >
            {trendPct < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
            {trendPct >= 0 ? "+" : ""}{trendPct.toFixed(0)}%
          </span>
        )}
      </div>
    </div>
  );
}

const REC_STYLE: Record<Recommendation, { label: string; cls: string }> = {
  scale: { label: "Escalar", cls: "text-emerald-300 bg-emerald-500/15 border-emerald-500/40 shadow-[0_0_12px_-2px] shadow-emerald-500/40" },
  keep: { label: "Manter", cls: "text-amber-300 bg-amber-500/10 border-amber-500/30" },
  cut: { label: "Cortar", cls: "text-red-300 bg-red-500/15 border-red-500/40 animate-pulse" },
  insufficient: { label: "Sem dados", cls: "text-slate-400 bg-slate-500/10 border-slate-600/40" },
};

function RecBadge({ r }: { r: Recommendation }) {
  const s = REC_STYLE[r];
  return <span className={cn("text-[11px] font-semibold px-2 py-0.5 rounded-md border", s.cls)}>{s.label}</span>;
}

const VERDICT_COLOR: Record<string, string> = {
  strong: "text-emerald-400 bg-emerald-500/10",
  medium: "text-amber-400 bg-amber-500/10",
  weak: "text-red-400 bg-red-500/10",
  unknown: "text-slate-500 bg-slate-500/10",
};

function ScorePill({ label, score, verdict }: { label: string; score: number; verdict: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-lg px-2.5 py-1 min-w-[58px]", VERDICT_COLOR[verdict] || VERDICT_COLOR.unknown)}>
      <span className="text-[10px] uppercase tracking-wide opacity-70">{label}</span>
      <span className="text-sm font-bold">{verdict === "unknown" ? "—" : score}</span>
    </div>
  );
}

function RetentionBars({ retention }: { retention: { stage: string; rate: number }[] }) {
  if (!retention.length) return null;
  return (
    <div className="flex items-end gap-1 h-10">
      {retention.map((r) => (
        <div key={r.stage} className="flex flex-col items-center gap-0.5" title={`${r.stage}: ${r.rate}%`}>
          <div
            className="w-3 rounded-sm bg-primary-500/70"
            style={{ height: `${Math.max(2, Math.min(100, r.rate)) * 0.32}px` }}
          />
          <span className="text-[8px] text-[#8A8F98]">{r.stage}</span>
        </div>
      ))}
    </div>
  );
}

function CostStep({ label, value }: { label: string; value: number | null }) {
  return (
    <div>
      <div className="text-sm font-semibold text-white">{R(value)}</div>
      <div className="text-[10px] text-[#8A8F98]">{label}</div>
    </div>
  );
}

// rankings da Meta: ABOVE_AVERAGE | AVERAGE | BELOW_AVERAGE_*
function RankBadge({ label, rank }: { label: string; rank: string | null }) {
  if (!rank) return null;
  const cls = rank.startsWith("ABOVE")
    ? "text-emerald-400 bg-emerald-500/10"
    : rank.startsWith("BELOW")
      ? "text-red-400 bg-red-500/10"
      : "text-slate-400 bg-slate-500/10";
  const txt = rank.startsWith("ABOVE") ? "↑" : rank.startsWith("BELOW") ? "↓" : "≈";
  return (
    <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-medium", cls)} title={`${label}: ${rank}`}>
      {label} {txt}
    </span>
  );
}

function FunnelBars({ funnel }: { funnel: { stage: string; value: number }[] }) {
  const max = Math.max(...funnel.map((f) => f.value), 1);
  return (
    <div className="space-y-2">
      {funnel.map((f, i) => {
        const prev = i > 0 ? funnel[i - 1].value : f.value;
        const conv = prev > 0 ? (f.value / prev) * 100 : 0;
        return (
          <div key={f.stage}>
            <div className="flex justify-between text-xs mb-0.5">
              <span className="text-[#8A8F98]">{f.stage}</span>
              <span className="text-white font-medium">
                {N(f.value)}
                {i > 0 && <span className="text-[#8A8F98] ml-2">{conv.toFixed(1)}%</span>}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-primary-600 to-primary-400" style={{ width: `${(f.value / max) * 100}%` }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

const AdCard = memo(function AdCard({ ad }: { ad: AdRow }) {
  const d = ad.diagnosis;
  return (
    <div className="bg-[#0F172A] border border-slate-800/60 rounded-xl p-4">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{ad.name}</p>
          <p className="text-[11px] text-[#8A8F98]">
            {ad.isVideo ? "Vídeo" : "Estático"} · {R(ad.metrics.spendBrl)} · {ad.metrics.purchases} compras · CAC {R(ad.metrics.cacMeta)}
            {ad.metrics.roas != null && <> · ROAS {ad.metrics.roas.toFixed(2)}x</>}
            {ad.ctrTrendPct != null && ad.ctrTrendPct < -30 && (
              <span className="text-red-400"> · CTR {ad.ctrTrendPct.toFixed(0)}%</span>
            )}
          </p>
        </div>
        <RecBadge r={ad.recommendation} />
      </div>

      {(ad.metrics.qualityRanking || ad.metrics.engagementRanking || ad.metrics.conversionRanking) && (
        <div className="flex gap-1.5 mb-2">
          <RankBadge label="Qualidade" rank={ad.metrics.qualityRanking} />
          <RankBadge label="Engaj." rank={ad.metrics.engagementRanking} />
          <RankBadge label="Conv." rank={ad.metrics.conversionRanking} />
        </div>
      )}

      <p className="text-xs text-slate-300 mb-3">{d.headline}</p>

      <div className="flex items-center gap-2 flex-wrap">
        <ScorePill label="Hook" score={d.hook.score} verdict={d.hook.verdict} />
        <ScorePill label="Corpo" score={d.body.score} verdict={d.body.verdict} />
        <ScorePill label="CTA" score={d.cta.score} verdict={d.cta.verdict} />
        {ad.isVideo && <div className="ml-auto"><RetentionBars retention={d.retention} /></div>}
      </div>

      {d.adjustments.length > 0 && (
        <ul className="mt-3 space-y-1">
          {d.adjustments.map((a, i) => (
            <li key={i} className="text-[11px] text-[#8A8F98] flex gap-1.5">
              <ChevronRight size={12} className="mt-0.5 shrink-0 text-primary-400" />{a}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

const CreativeCard = memo(function CreativeCard({ c }: { c: CreativeRow }) {
  const d = c.diagnosis;
  const name = c.title || c.name || c.id;
  return (
    <div className="bg-[#0F172A] border border-slate-800/60 rounded-xl p-4">
      <div className="flex items-start gap-3 mb-2">
        {c.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.thumbnailUrl} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-700/60" />
        ) : (
          <div className="w-12 h-12 rounded-lg bg-slate-800 shrink-0 flex items-center justify-center text-[#8A8F98]">
            {c.isVideo ? "▶" : "▦"}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">{name}</p>
          <p className="text-[11px] text-[#8A8F98]">
            {c.isVideo ? "Vídeo" : "Estático"} · usado em <strong className="text-slate-300">{c.adCount}</strong> {c.adCount === 1 ? "anúncio" : "anúncios"}
          </p>
          <p className="text-[11px] text-[#8A8F98]">
            {R(c.metrics.spendBrl)} · {c.metrics.purchases} compras · CAC {R(c.metrics.cacMeta)}
            {c.metrics.roas != null && <> · ROAS {c.metrics.roas.toFixed(2)}x</>}
          </p>
        </div>
        <RecBadge r={c.recommendation} />
      </div>

      {(c.metrics.qualityRanking || c.metrics.engagementRanking || c.metrics.conversionRanking) && (
        <div className="flex gap-1.5 mb-2">
          <RankBadge label="Qualidade" rank={c.metrics.qualityRanking} />
          <RankBadge label="Engaj." rank={c.metrics.engagementRanking} />
          <RankBadge label="Conv." rank={c.metrics.conversionRanking} />
        </div>
      )}

      <p className="text-xs text-slate-300 mb-3">{d.headline}</p>

      <div className="flex items-center gap-2 flex-wrap">
        <ScorePill label="Hook" score={d.hook.score} verdict={d.hook.verdict} />
        <ScorePill label="Corpo" score={d.body.score} verdict={d.body.verdict} />
        <ScorePill label="CTA" score={d.cta.score} verdict={d.cta.verdict} />
        {c.isVideo && <div className="ml-auto"><RetentionBars retention={d.retention} /></div>}
      </div>

      {d.adjustments.length > 0 && (
        <ul className="mt-3 space-y-1">
          {d.adjustments.map((a, i) => (
            <li key={i} className="text-[11px] text-[#8A8F98] flex gap-1.5">
              <ChevronRight size={12} className="mt-0.5 shrink-0 text-primary-400" />{a}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
});

// ----- página -----------------------------------------------------------------

export default function MetaIntelligencePage() {
  const [days, setDays] = useState(7);
  const [locale, setLocale] = useState<string | null>(null);

  const { since, until } = useMemo(() => rangeFor(days), [days]);
  const qs = new URLSearchParams({ since, until });
  if (locale) qs.set("locale", locale);
  const key = `/api/admin/meta-intelligence?${qs}`;

  const { data, isLoading, isValidating, refresh } = useCachedFetch<MetaDashboard>(key, {
    keepPreviousData: true,
  });

  const noActivity = data && data.account.metrics.impressions === 0;

  return (
    <div className="min-h-screen bg-[#0B0F1A] text-white p-4 lg:p-6 max-w-7xl mx-auto">
      {/* header */}
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2">
            <Target size={20} className="text-primary-400" />
            Inteligência de Ads
          </h1>
          <p className="text-xs text-[#8A8F98] mt-0.5">
            {data?.lastSyncAt
              ? `Último sync: ${new Date(data.lastSyncAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}`
              : "Análise automática de campanhas pelas métricas"}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {data?.filters.locales && data.filters.locales.length > 0 && (
            <div className="flex gap-1 bg-[#0F172A] rounded-lg p-0.5 border border-slate-800/60">
              <button
                onClick={() => setLocale(null)}
                className={cn("text-xs px-2 py-1 rounded-md", !locale ? "bg-primary-600 text-white" : "text-[#8A8F98]")}
              >Todos</button>
              {data.filters.locales.map((l) => (
                <button
                  key={l}
                  onClick={() => setLocale(l)}
                  className={cn("text-xs px-2 py-1 rounded-md", locale === l ? "bg-primary-600 text-white" : "text-[#8A8F98]")}
                >{LOCALE_LABEL[l] || l}</button>
              ))}
            </div>
          )}
          <div className="flex gap-1 bg-[#0F172A] rounded-lg p-0.5 border border-slate-800/60">
            {PRESETS.map((p) => (
              <button
                key={p.days}
                onClick={() => setDays(p.days)}
                className={cn("text-xs px-2.5 py-1 rounded-md", days === p.days ? "bg-primary-600 text-white" : "text-[#8A8F98]")}
              >{p.label}</button>
            ))}
          </div>
          <button
            onClick={refresh}
            className="bg-[#0F172A] border border-slate-800/60 rounded-lg p-2 text-[#8A8F98] hover:text-white"
            title="Atualizar"
          >
            <RefreshCw size={14} className={isValidating ? "animate-spin" : ""} />
          </button>
        </div>
      </div>

      {isLoading && !data && (
        <div className="text-center text-[#8A8F98] py-20">Carregando métricas…</div>
      )}

      {data && (
        <>
          {noActivity && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 mb-5 text-sm text-amber-300">
              Sem veiculação no período. A conta está sem campanhas ativas — os dados aparecem assim que você reativar (ou aumente o período para ver o histórico).
            </div>
          )}

          {/* INSIGHTS & AÇÕES — o dashboard fazendo a análise */}
          {data.insights.length > 0 && (
            <section className="mb-6">
              <h2 className="text-sm font-semibold text-[#8A8F98] mb-2 flex items-center gap-1.5">
                <Activity size={14} className="text-primary-400" /> Insights & Ações
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {data.insights.map((i) => <InsightCard key={i.id} i={i} />)}
              </div>
            </section>
          )}

          {/* KPIs */}
          <section className="grid grid-cols-2 lg:grid-cols-6 gap-3 mb-6">
            <KpiCard icon={DollarSign} label="Gasto" value={Rk(data.account.metrics.spendBrl)}
              sub={`${data.account.metrics.purchases} compras`} trendPct={data.trend.spendPct} />
            <KpiCard icon={Target} label="CAC (Meta)" value={R(data.account.metrics.cacMeta)}
              sub={`alvo ${R(data.cacTarget)}`} trendPct={data.trend.cacPct} invertTrend />
            <KpiCard icon={DollarSign} label="CAC real" value={R(data.account.cacReal)}
              sub={data.account.paybackMonths != null ? `payback ${data.account.paybackMonths}m` : `${data.account.payers} pagantes`} />
            <KpiCard icon={TrendingUp} label="ROAS (pixel)" value={data.account.metrics.roas != null ? `${data.account.metrics.roas.toFixed(2)}x` : "—"} />
            <KpiCard icon={MousePointerClick} label="CTR-link" value={`${data.account.metrics.linkCtr.toFixed(2)}%`}
              trendPct={data.trend.ctrPct} />
            <KpiCard icon={Repeat} label="CPM" value={R(data.account.metrics.cpmBrl)}
              sub={`freq ${data.account.metrics.frequency}`} trendPct={data.trend.cpmPct} invertTrend />
          </section>

          {/* funil + campanhas */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
            <section className="bg-[#0F172A] border border-slate-800/60 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-white mb-3 flex items-center gap-1.5">
                <Eye size={14} className="text-primary-400" /> Funil
              </h2>
              <FunnelBars funnel={data.account.funnel} />
              <div className="mt-3 pt-3 border-t border-slate-800/60 grid grid-cols-3 gap-2 text-center">
                <CostStep label="por clique" value={data.account.metrics.cpcBrl} />
                <CostStep label="por checkout" value={data.account.metrics.cpaCheckout} />
                <CostStep label="por compra" value={data.account.metrics.cacMeta} />
              </div>
            </section>

            <section className="lg:col-span-2">
              <h2 className="text-sm font-semibold text-white mb-3">Campanhas</h2>
              <div className="space-y-2">
                {data.campaigns.length === 0 && <p className="text-xs text-[#8A8F98]">Nenhuma campanha com dados no período.</p>}
                {data.campaigns.map((c) => <CampaignRowItem key={c.id} c={c} target={data.cacTarget} />)}
              </div>
            </section>
          </div>

          {/* CRIATIVOS — diagnóstico consolidado (todos os anúncios que usam o mesmo criativo) */}
          {data.creatives.length > 0 && (
            <section className="mb-6">
              <h2 className="text-sm font-semibold text-white mb-1">Criativos — diagnóstico consolidado</h2>
              <p className="text-[11px] text-[#8A8F98] mb-3">Soma todos os anúncios que usam o mesmo criativo. É a visão certa para decidir sobre o criativo em si.</p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {data.creatives.map((c) => <CreativeCard key={c.id} c={c} />)}
              </div>
            </section>
          )}

          {/* anúncios — diagnóstico por anúncio individual (detalhe) */}
          {data.ads.length > 0 && (
            <section>
              <h2 className="text-sm font-semibold text-white mb-1">Anúncios — detalhe individual</h2>
              <p className="text-[11px] text-[#8A8F98] mb-3">Cada anúncio separado (mesmo criativo pode aparecer em vários, com público/colocação diferentes).</p>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {data.ads.map((ad) => <AdCard key={ad.id} ad={ad} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const CampaignRowItem = memo(function CampaignRowItem({ c, target }: { c: CampaignRow; target: number }) {
  const cacOff = c.metrics.cacMeta != null && c.metrics.cacMeta > target;
  return (
    <div className="bg-[#0F172A] border border-slate-800/60 rounded-xl p-3 flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium text-white truncate">{c.name}</p>
          {c.locale && <span className="text-[10px] text-[#8A8F98]">{LOCALE_LABEL[c.locale] || c.locale}</span>}
        </div>
        <p className="text-[11px] text-[#8A8F98]">
          {R(c.metrics.spendBrl)} · {c.metrics.purchases} compras ·{" "}
          <span className={cacOff ? "text-red-400" : "text-emerald-400"}>CAC {R(c.metrics.cacMeta)}</span>
          {c.cacReal != null && <span className="text-sky-400"> · real {R(c.cacReal)}</span>}
        </p>
      </div>
      <div className="text-right">
        <div className="text-xs text-[#8A8F98]">CTR {c.metrics.linkCtr.toFixed(2)}%</div>
        <div className="text-[11px] text-[#8A8F98]">freq {c.metrics.frequency}</div>
      </div>
      <RecBadge r={c.recommendation} />
    </div>
  );
});
