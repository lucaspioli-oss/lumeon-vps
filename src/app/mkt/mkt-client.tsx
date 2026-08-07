"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { MktMetrics } from "@/lib/mkt-metrics";
import {
  BOTTLENECKS,
  CHANNELS,
  UNLOCK_CONDITIONS,
  EXPERIMENTS,
  CALENDAR,
  GOVERNANCE_METRICS,
  DOCS,
} from "./mkt-content";

// ── helpers ──────────────────────────────────────────────────────

const brl = (cents: number) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

const pctStr = (v: number | null | undefined) =>
  v == null ? "—" : `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

const TABS = [
  { id: "visao", label: "Visão geral" },
  { id: "diag", label: "Diagnóstico" },
  { id: "estr", label: "Estratégia" },
  { id: "canais", label: "Canais" },
  { id: "funil", label: "Meio e fundo" },
  { id: "exp", label: "Experimentos" },
  { id: "cal", label: "Calendário" },
  { id: "docs", label: "Documentos" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const STORAGE_KEY = "lumeon.mkt.done.v1";

// ── átomos visuais ───────────────────────────────────────────────

function Badge({
  tone = "mut",
  children,
}: {
  tone?: "crit" | "warn" | "good" | "acc" | "mut";
  children: React.ReactNode;
}) {
  const tones: Record<string, string> = {
    crit: "bg-rose-50 text-rose-800 border-rose-200",
    warn: "bg-amber-50 text-amber-800 border-amber-200",
    good: "bg-emerald-50 text-emerald-800 border-emerald-200",
    acc: "bg-violet-50 text-violet-800 border-violet-200",
    mut: "bg-slate-50 text-slate-600 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-md border border-slate-200 bg-white p-4 sm:p-5 ${className}`}>{children}</div>
  );
}

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mt-9">
      <h3 className="text-base font-semibold tracking-tight text-slate-900">{title}</h3>
      {note && <p className="mt-1 max-w-[70ch] text-[13px] leading-relaxed text-slate-500">{note}</p>}
      <div className="mt-4">{children}</div>
    </div>
  );
}

function Kpi({
  label,
  value,
  meta,
  alert,
}: {
  label: string;
  value: string;
  meta?: string;
  alert?: boolean;
}) {
  return (
    <div className="bg-white p-4">
      <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">{label}</div>
      <div
        className={`mt-1.5 text-2xl font-semibold leading-none tracking-tight tabular-nums ${
          alert ? "text-rose-600" : "text-slate-900"
        }`}
      >
        {value}
      </div>
      {meta && <div className="mt-1.5 font-mono text-[11px] text-slate-500">{meta}</div>}
    </div>
  );
}

function Callout({
  children,
  tone = "acc",
}: {
  children: React.ReactNode;
  tone?: "acc" | "crit";
}) {
  const border = tone === "crit" ? "border-l-rose-500" : "border-l-violet-500";
  return (
    <div className={`rounded-md border border-slate-200 border-l-[3px] ${border} bg-slate-50/70 p-4 sm:p-5`}>
      <div className="space-y-2.5 text-[14px] leading-relaxed text-slate-700">{children}</div>
    </div>
  );
}

function Table({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
      <table className="w-full min-w-[560px] border-collapse text-[13.5px]">
        <thead className="bg-slate-50">{head}</thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const th = "border-b border-slate-200 px-3.5 py-2.5 text-left font-mono text-[10px] font-semibold uppercase tracking-[0.09em] text-slate-500 whitespace-nowrap";
const td = "border-b border-slate-100 px-3.5 py-2.5 align-top text-slate-700";
const tdn = `${td} font-mono tabular-nums whitespace-nowrap`;

// ── barras ───────────────────────────────────────────────────────

function BandBars({ bands }: { bands: MktMetrics["usageBands"] }) {
  const max = Math.max(...bands.map((b) => b.retention), 1);
  return (
    <div className="space-y-2.5">
      {bands.map((b) => {
        const hi = b.band === "e_21plus";
        return (
          <div key={b.band} className="grid grid-cols-[92px_1fr_92px] items-center gap-3 sm:grid-cols-[120px_1fr_104px]">
            <div className="text-right text-[13px] text-slate-600">{b.label}</div>
            <div className="h-[22px] overflow-hidden rounded-[3px] bg-slate-100">
              <div
                className={`h-full rounded-r-[3px] ${hi ? "bg-emerald-600" : "bg-violet-500/35"}`}
                style={{ width: `${Math.max((b.retention / max) * 100, b.retention > 0 ? 2 : 0)}%` }}
                title={`${b.users} usuários · ${b.active} ativos`}
              />
            </div>
            <div className="text-right">
              <span
                className={`font-mono text-[12.5px] font-semibold tabular-nums ${
                  hi ? "text-emerald-700" : "text-slate-700"
                }`}
              >
                {pctStr(b.retention)}
              </span>
              <div className="font-mono text-[10.5px] tabular-nums text-slate-400">
                {b.active}/{b.users}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function FunnelBars({ steps }: { steps: MktMetrics["usageFunnel"] }) {
  return (
    <div className="space-y-1.5">
      {steps.map((s, i) => {
        const last = i === steps.length - 1;
        return (
          <div key={s.label} className="grid items-center gap-3 sm:grid-cols-[1fr_240px]">
            <div
              className={`flex h-[30px] min-w-[58px] items-center rounded-[3px] px-2.5 font-mono text-[12px] font-semibold text-white ${
                last ? "bg-emerald-600" : "bg-violet-500"
              }`}
              style={{ width: `${Math.max(s.pct, 5)}%` }}
            >
              {s.value}
            </div>
            <div className="text-[12.5px] leading-tight text-slate-600">
              <b className="font-semibold text-slate-900">{s.label}</b>
              <span className="ml-1.5 font-mono tabular-nums text-slate-400">{pctStr(s.pct)}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function Sparkline({ points }: { points: MktMetrics["weeklyTraffic"] }) {
  if (points.length < 2) return <p className="text-[13px] text-slate-500">Sem dados suficientes.</p>;
  const max = Math.max(...points.map((p) => p.sessions), 1);
  return (
    <div className="flex items-end gap-1.5" style={{ height: 92 }}>
      {points.map((p, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1.5" title={`${p.sessions} sessões`}>
          <div
            className="w-full rounded-t-[2px] bg-violet-500/70"
            style={{ height: `${Math.max((p.sessions / max) * 72, 2)}px` }}
          />
          <span className="font-mono text-[9.5px] tabular-nums text-slate-400">{p.week}</span>
        </div>
      ))}
    </div>
  );
}

// ── página ───────────────────────────────────────────────────────

export default function MktClient() {
  const [tab, setTab] = useState<TabId>("visao");
  const [data, setData] = useState<MktMetrics | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState<Record<string, boolean>>({});

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`/api/mkt/metrics${force ? "?nocache=1" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`Falha ${res.status}`);
      setData(await res.json());
    } catch {
      setErr("Não foi possível carregar as métricas. Tente atualizar.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setDone(JSON.parse(raw));
    } catch {
      /* localStorage indisponível — o painel funciona sem as marcações */
    }
  }, [load]);

  const toggle = useCallback((key: string) => {
    setDone((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* sem persistência, mas a marcação vale para a sessão */
      }
      return next;
    });
  }, []);

  const o = data?.overview;

  // Conversão visita→cadastro dos últimos 30 dias, a métrica de governo nº 3.
  const funnelRate = useMemo(() => {
    if (!data) return null;
    const views = data.lpFunnel.find((s) => s.event === "page_view")?.sessions ?? 0;
    if (!views || !o) return null;
    return Math.round((o.signups30d / views) * 10000) / 100;
  }, [data, o]);

  const bandTop = data?.usageBands.find((b) => b.band === "e_21plus");
  const totalBands = data?.usageBands.reduce((a, b) => a + b.users, 0) ?? 0;
  const crossRate = bandTop && totalBands ? Math.round((bandTop.users / totalBands) * 1000) / 10 : null;

  const doneCount = Object.values(done).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-white text-slate-900 antialiased" style={{ colorScheme: "light" }}>
      <div className="flex flex-col lg:flex-row">
        {/* nav */}
        <aside className="border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:w-[236px] lg:shrink-0 lg:border-b-0 lg:border-r">
          <div className="border-b border-slate-200 px-5 py-5">
            <h1 className="text-[17px] font-semibold tracking-tight">Lumeon</h1>
            <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-slate-500">
              Central de marketing
            </p>
          </div>
          <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col lg:overflow-visible">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id}
                className={`whitespace-nowrap rounded px-3 py-2 text-left text-[14px] transition-colors ${
                  tab === t.id
                    ? "bg-violet-50 font-medium text-violet-800"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div className="hidden border-t border-slate-200 px-5 py-4 font-mono text-[10.5px] leading-relaxed text-slate-500 lg:block">
            {data ? (
              <>
                Dados: PostgreSQL prod
                <br />
                Atualizado:{" "}
                {new Date(data.generatedAt).toLocaleString("pt-BR", {
                  day: "2-digit",
                  month: "2-digit",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                <br />
                <button
                  onClick={() => load(true)}
                  className="mt-2 rounded border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50"
                >
                  Atualizar agora
                </button>
              </>
            ) : (
              "Carregando…"
            )}
          </div>
        </aside>

        <main className="min-w-0 flex-1 px-5 pb-24 pt-7 sm:px-8 lg:px-10">
          {err && (
            <div className="mb-6 rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-[13.5px] text-rose-800">
              {err}{" "}
              <button onClick={() => load(true)} className="underline">
                Tentar de novo
              </button>
            </div>
          )}

          {/* ───────── VISÃO GERAL ───────── */}
          {tab === "visao" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Visão geral</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">O estado real do negócio</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Números vivos do banco de produção. Pagante exclui cortesia; venda real exige assinatura
                  criada, não plano pretendido no trial.
                </p>
              </header>

              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 sm:grid-cols-3 lg:grid-cols-6">
                <Kpi
                  label="Pagantes reais"
                  value={loading ? "…" : String(o?.payingUsers ?? "—")}
                  meta="meta 90d · 90"
                />
                <Kpi label="MRR" value={loading ? "…" : brl(o?.mrrCents ?? 0)} meta="meta 90d · R$ 2.700" />
                <Kpi
                  label="Cadastros 7d"
                  value={loading ? "…" : String(o?.signups7d ?? "—")}
                  meta={`30 dias · ${o?.signups30d ?? "—"}`}
                  alert={(o?.signups7d ?? 1) === 0}
                />
                <Kpi
                  label="Visita → cadastro"
                  value={funnelRate == null ? "—" : pctStr(funnelRate)}
                  meta="meta 90d · 1,2%"
                  alert={funnelRate != null && funnelRate < 1.2}
                />
                <Kpi
                  label="Cruzam 21 dias"
                  value={crossRate == null ? "—" : pctStr(crossRate)}
                  meta="meta 90d · 20%"
                  alert={crossRate != null && crossRate < 20}
                />
                <Kpi
                  label="Vida média"
                  value={o?.avgLifetimeDays ? `${o.avgLifetimeDays} d` : "—"}
                  meta="meta 90d · 75 d"
                />
              </div>

              <Section
                title="A causa raiz: o limiar dos 21 dias"
                note="Retenção por quanto o usuário efetivamente usou o produto. Base: usuários com plano, excluindo cortesias."
              >
                <Card>
                  {data ? <BandBars bands={data.usageBands} /> : <p className="text-slate-500">Carregando…</p>}
                  <p className="mt-4 border-t border-slate-100 pt-3.5 font-mono text-[11.5px] leading-relaxed text-slate-500">
                    Não é uma curva — é um degrau. Quem cruza 21 dias de uso fica; quem não cruza sai,
                    independentemente do esforço aplicado antes disso.
                  </p>
                </Card>
              </Section>

              <Section
                title="O funil verdadeiro"
                note="Separando o que estava misturado: cadastro não é uso, e trial não é venda."
              >
                <Card>
                  {data ? (
                    <FunnelBars steps={data.usageFunnel} />
                  ) : (
                    <p className="text-slate-500">Carregando…</p>
                  )}
                </Card>
              </Section>

              <Section title="O achado que reinterpreta tudo">
                <Callout tone="crit">
                  <p>
                    <strong className="font-semibold">
                      Quem nunca abriu o produto converte em assinatura a 12,9%. Quem usou 7–20 dias converte
                      a 13,3%.
                    </strong>
                  </p>
                  <p>
                    Se o uso não altera a conversão, a conversão não vem do produto — vem do cartão cadastrado
                    e da cobrança automática ao fim dos 7 dias de trial. É receita por inércia.
                  </p>
                  <p>
                    Isso explica o resto: o cancelamento médio no 38º dia não é cliente satisfeito que
                    esfriou, é a pessoa percebendo uma cobrança que não queria — e é a origem dos reembolsos.
                  </p>
                  <p className="pt-1 font-mono text-[11.5px] leading-relaxed text-slate-500">
                    O problema não é que as pessoas experimentam o Lumeon e não gostam. É que elas não
                    experimentam — e são cobradas mesmo assim.
                  </p>
                </Callout>
              </Section>

              <Section title="As 5 ações que mais importam">
                <Table
                  head={
                    <tr>
                      <th className={`${th} w-8`}>#</th>
                      <th className={th}>Ação</th>
                      <th className={`${th} w-20`}>Semana</th>
                      <th className={th}>Retorno esperado</th>
                    </tr>
                  }
                >
                  {[
                    ["1", "Entrevistar 10 pessoas que pararam no dia 1–2", "1", "Revela a causa de 71% da perda"],
                    ["2", "Recuperar os clientes em past_due", "1", `+${o?.pastDue ?? "—"} assinaturas, em dias`],
                    ["3", "Levar mais gente ao limiar de 21 dias", "3–10", "Quadruplica a base retida"],
                    ["4", "Testar trial de 14 dias sem cartão", "4–8", "Para de cobrar quem não ativou"],
                    ["5", "Publicar 30 artigos com camada de GEO", "3–13", "Constrói o motor permanente"],
                  ].map((r) => (
                    <tr key={r[0]} className="hover:bg-slate-50">
                      <td className={tdn}>{r[0]}</td>
                      <td className={`${td} font-medium text-slate-900`}>{r[1]}</td>
                      <td className={tdn}>{r[2]}</td>
                      <td className={td}>{r[3]}</td>
                    </tr>
                  ))}
                </Table>
              </Section>
            </section>
          )}

          {/* ───────── DIAGNÓSTICO ───────── */}
          {tab === "diag" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Diagnóstico</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">Onde o funil vaza</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Seis gargalos ordenados por impacto. G0 é anterior a todos os outros — foi descoberto ao
                  separar uso de cadastro.
                </p>
              </header>

              <div className="grid gap-3.5 sm:grid-cols-2">
                {BOTTLENECKS.map((b) => (
                  <Card key={b.id}>
                    <div className="mb-2.5 flex items-center gap-2.5">
                      <Badge tone={b.severity === "info" ? "mut" : b.severity}>
                        {b.severity === "crit" ? "● Crítico" : b.severity === "warn" ? "▲ Atenção" : "○ Médio"}
                      </Badge>
                      <strong className="text-[14px] font-semibold">
                        {b.id} · {b.title}
                      </strong>
                    </div>
                    <p className="text-[13.5px] leading-relaxed text-slate-700">{b.symptom}</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed text-slate-500">{b.why}</p>
                  </Card>
                ))}
              </div>

              <Section title="Canais — o orgânico retém melhor" note="Cadastros por origem, com quantos permanecem pagantes. O canal seleciona o cliente.">
                <Table
                  head={
                    <tr>
                      <th className={th}>Origem</th>
                      <th className={th}>Cadastros</th>
                      <th className={th}>Ativos hoje</th>
                      <th className={th}>Sobrevivência</th>
                    </tr>
                  }
                >
                  {(data?.channels ?? []).map((c) => (
                    <tr key={c.source} className="hover:bg-slate-50">
                      <td className={`${td} font-medium text-slate-900`}>{c.source}</td>
                      <td className={tdn}>{c.signups}</td>
                      <td className={tdn}>{c.active}</td>
                      <td className={td}>
                        <Badge tone={c.retention >= 18 ? "good" : c.retention >= 10 ? "warn" : "crit"}>
                          {c.retention >= 18 ? "▲" : "▼"} {pctStr(c.retention)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </Table>
              </Section>

              <Section title="Funil da landing page" note="Sessões únicas nos últimos 30 dias.">
                <Table
                  head={
                    <tr>
                      <th className={th}>Etapa</th>
                      <th className={th}>Sessões</th>
                    </tr>
                  }
                >
                  {(data?.lpFunnel ?? []).map((s) => (
                    <tr key={s.event} className="hover:bg-slate-50">
                      <td className={`${td} font-medium text-slate-900`}>{s.label}</td>
                      <td className={tdn}>{s.sessions}</td>
                    </tr>
                  ))}
                </Table>
              </Section>

              <Section title="Tráfego semanal" note="Sessões únicas na landing page, últimas 10 semanas.">
                <Card>{data ? <Sparkline points={data.weeklyTraffic} /> : null}</Card>
              </Section>

              <Section title="Coortes mensais" note="As coortes recentes parecem melhores por ilusão de janela: ainda não completaram o tempo médio até o cancelamento.">
                <Table
                  head={
                    <tr>
                      <th className={th}>Mês</th>
                      <th className={th}>Cadastros</th>
                      <th className={th}>Ativos hoje</th>
                      <th className={th}>Retenção</th>
                    </tr>
                  }
                >
                  {(data?.cohorts ?? []).map((c) => (
                    <tr key={c.month} className="hover:bg-slate-50">
                      <td className={`${td} font-medium text-slate-900`}>{c.month}</td>
                      <td className={tdn}>{c.signups}</td>
                      <td className={tdn}>{c.active}</td>
                      <td className={tdn}>{pctStr(c.retention)}</td>
                    </tr>
                  ))}
                </Table>
              </Section>

              <Section title="Estado da base">
                <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                  <Card>
                    <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">Cobrança falha</div>
                    <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">{o?.pastDue ?? "—"}</div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                      Decidiram pagar e a cobrança falhou. Receita mais fácil do projeto.
                    </p>
                  </Card>
                  <Card>
                    <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">Cancelados</div>
                    <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">{o?.canceled ?? "—"}</div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                      Lista mais qualificada disponível. Ninguém perguntou por que saíram.
                    </p>
                  </Card>
                  <Card>
                    <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">Assinaturas reais</div>
                    <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">
                      {o?.activeSubscriptions ?? "—"}
                      <span className="text-base text-slate-400"> / {o?.realSubscriptions ?? "—"}</span>
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                      Ativas sobre o total já criado (Stripe + Apple).
                    </p>
                  </Card>
                  <Card>
                    <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">Reembolsos</div>
                    <div className="mt-1.5 text-2xl font-semibold tabular-nums tracking-tight">{o?.refunded ?? "—"}</div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-slate-600">
                      Sintoma de cobrança não reconhecida, não de produto ruim.
                    </p>
                  </Card>
                </div>
              </Section>
            </section>
          )}

          {/* ───────── ESTRATÉGIA ───────── */}
          {tab === "estr" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Estratégia</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">A matemática que governa as decisões</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  O objetivo é aumentar a base minimizando CAC. Os dados mostram que CAC não é o problema
                  principal — ativação e LTV são.
                </p>
              </header>

              <Section title="A equação">
                <Card>
                  <p className="py-3 text-center font-mono text-[15px] text-slate-600">CAC ≤ LTV ÷ 3</p>
                  <Table
                    head={
                      <tr>
                        <th className={th}>Cenário</th>
                        <th className={th}>LTV líquido</th>
                        <th className={th}>CAC máximo</th>
                        <th className={th}>Situação</th>
                      </tr>
                    }
                  >
                    <tr>
                      <td className={`${td} font-medium text-slate-900`}>Hoje</td>
                      <td className={tdn}>R$ 26</td>
                      <td className={tdn}>R$ 9</td>
                      <td className={td}>
                        <Badge tone="crit">● Nenhum canal pago fecha</Badge>
                      </td>
                    </tr>
                    <tr>
                      <td className={td}>Pós-ativação</td>
                      <td className={tdn}>R$ 52</td>
                      <td className={tdn}>R$ 17</td>
                      <td className={td}>
                        <Badge tone="warn">▲ Retargeting marginal</Badge>
                      </td>
                    </tr>
                    <tr>
                      <td className={td}>Meta 6 meses</td>
                      <td className={tdn}>R$ 84</td>
                      <td className={tdn}>R$ 28</td>
                      <td className={td}>
                        <Badge tone="good">▲ Escala com folga</Badge>
                      </td>
                    </tr>
                  </Table>
                  <p className="mt-3.5 font-mono text-[11.5px] leading-relaxed text-slate-500">
                    Com LTV de R$36, o teto de CAC é R$9 — e nenhuma mídia entrega cliente retido a R$9. A
                    priorização orgânica não é preferência estética: é a única com matemática viável hoje.
                  </p>
                </Card>
              </Section>

              <Section title="Sequenciamento" note="A ordem não é negociável: cada fase destrava a economia da seguinte.">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {[
                    ["crit", "Fase 0 · sem 1–6", "Ativação", "Entrevistas, primeira ação obrigatória, lembrete nos dias 1 e 2. Meta: % que atinge 21 dias, de 4,5% para 20%."],
                    ["warn", "Fase 1 · sem 1–4", "Parar o vazamento", "Checkout, cobranças falhas, instrumentação, hero. Funil de 0,38% para 0,8%. Zero mídia."],
                    ["acc", "Fase 2 · sem 5–16", "Motor orgânico", "SEO, GEO, conteúdo, indicação, ASO. Começa cedo porque a latência é de 8 a 16 semanas."],
                    ["mut", "Fase 3 · sem 12+", "Pago — travado", "Só com LTV ≥ R$52 e funil ≥ 1,2%. Retargeting apenas, R$45/dia."],
                  ].map(([tone, phase, title, desc]) => (
                    <Card key={phase as string} className={tone === "mut" ? "bg-slate-50/70" : ""}>
                      <Badge tone={tone as "crit" | "warn" | "acc" | "mut"}>{phase}</Badge>
                      <h4 className="mt-2.5 text-[14.5px] font-semibold">{title}</h4>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">{desc}</p>
                    </Card>
                  ))}
                </div>
              </Section>

              <Section title="Monetização" note="O modelo de cobrança é variável de marketing. Mas cobrar melhor de quem não usa é otimizar o número errado.">
                <Callout>
                  <p>
                    <strong className="font-semibold">Correção registrada:</strong> a análise inicial concluiu
                    que planos longos retinham 6x melhor e recomendou anual como padrão de entrada. A tese não
                    sobreviveu ao controle por uso.
                  </p>
                  <p>
                    O campo <code className="rounded bg-white px-1 py-0.5 font-mono text-[12px]">plan</code>{" "}
                    registra intenção de trial, não venda. E quem contrata trimestral ou anual é quem já usa
                    muito — a variável causal é engajamento, não plano.
                  </p>
                  <p>
                    O experimento foi retirado antes de executar e substituído por:{" "}
                    <strong className="font-semibold">oferecer anual a quem já cruzou 21 dias de uso.</strong>
                  </p>
                </Callout>
                <div className="mt-3.5 grid gap-3.5 sm:grid-cols-2">
                  <Card>
                    <h4 className="text-[14px] font-semibold">Continua valendo agora</h4>
                    <ul className="mt-2 space-y-1.5 pl-4 text-[13.5px] leading-relaxed text-slate-700 [&>li]:list-disc">
                      <li><b className="font-semibold">Trial sem cartão</b> — para de cobrar quem não ativou</li>
                      <li><b className="font-semibold">Recuperar cobranças falhas</b> — independe de ativação</li>
                      <li><b className="font-semibold">Taxa da Apple</b> — 15-30% contra ~4% do Stripe</li>
                    </ul>
                  </Card>
                  <Card>
                    <h4 className="text-[14px] font-semibold">Adiado para o mês 5+</h4>
                    <ul className="mt-2 space-y-1.5 pl-4 text-[13.5px] leading-relaxed text-slate-700 [&>li]:list-disc">
                      <li><b className="font-semibold">Freemium</b> — mede reação de quem não usa</li>
                      <li><b className="font-semibold">Teste de preço</b> — preço só importa a quem percebeu valor</li>
                      <li><b className="font-semibold">Oferta de fundador</b> — exige audiência construída</li>
                    </ul>
                  </Card>
                </div>
              </Section>

              <Section title="Posicionamento">
                <div className="grid gap-3.5 sm:grid-cols-3">
                  {[
                    ["Categoria", "“O sistema operacional da sua vida pessoal.” Usar em marca, SEO e institucional."],
                    ["Entrada", "“Comece por uma área. Em 7 dias você vê o padrão que nunca enxergou.” Verificável dentro do trial."],
                    ["Permanência", "“Cada área que você ativa deixa as outras mais inteligentes.” Amplitude retém, não adquire."],
                  ].map(([k, v]) => (
                    <Card key={k}>
                      <div className="font-mono text-[10px] uppercase tracking-[0.09em] text-slate-500">{k}</div>
                      <p className="mt-2 text-[13.5px] leading-relaxed text-slate-700">{v}</p>
                    </Card>
                  ))}
                </div>
                <p className="mt-3 font-mono text-[11.5px] leading-relaxed text-slate-500">
                  A promessa de substituir 7 apps gera clique e destrói retenção: ninguém migra 6 áreas da vida
                  em 14 dias, não reconhece o que foi prometido, e sai.
                </p>
              </Section>
            </section>
          )}

          {/* ───────── CANAIS ───────── */}
          {tab === "canais" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Topo de funil</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">Nove canais, priorizados</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  De 400 para 12.000 sessões/mês em 180 dias, com custo marginal próximo de zero. Todo canal
                  nasce com meta, prazo e critério de morte.
                </p>
              </header>

              {(["P0", "P1", "P2", "P3"] as const).map((p) => {
                const list = CHANNELS.filter((c) => c.priority === p);
                if (!list.length) return null;
                const titles = {
                  P0: "P0 — semanas 2 a 4",
                  P1: "P1 — semanas 4 a 6",
                  P2: "P2 — semanas 6 a 11",
                  P3: "P3 — travado",
                };
                return (
                  <Section key={p} title={titles[p]}>
                    <div className="grid gap-3.5 lg:grid-cols-3">
                      {list.map((c) => (
                        <Card key={c.name} className={c.locked ? "bg-slate-50/70" : ""}>
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-[14.5px] font-semibold">{c.name}</h4>
                            <Badge tone={p === "P0" ? "crit" : p === "P1" ? "warn" : "mut"}>
                              {c.locked ? "🔒 Travado" : c.priority}
                            </Badge>
                          </div>
                          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">{c.role}</p>
                          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-2.5 gap-y-1 font-mono text-[11px]">
                            <dt className="text-slate-400">Meta</dt>
                            <dd className="text-slate-600">{c.goal}</dd>
                            <dt className="text-slate-400">Latência</dt>
                            <dd className="text-slate-600">{c.latency}</dd>
                            <dt className="text-slate-400">Morte</dt>
                            <dd className="text-slate-600">{c.death}</dd>
                          </dl>
                        </Card>
                      ))}
                    </div>
                  </Section>
                );
              })}

              <Section title="Condições para destravar a mídia paga" note="As seis precisam estar cumpridas. Verificação na semana 12.">
                <Table
                  head={
                    <tr>
                      <th className={th}>Condição</th>
                      <th className={th}>Hoje</th>
                      <th className={th}>Alvo</th>
                    </tr>
                  }
                >
                  {UNLOCK_CONDITIONS.map((c) => (
                    <tr key={c.label} className="hover:bg-slate-50">
                      <td className={`${td} font-medium text-slate-900`}>{c.label}</td>
                      <td className={tdn}>{c.now}</td>
                      <td className={tdn}>{c.target}</td>
                    </tr>
                  ))}
                </Table>
              </Section>
            </section>
          )}

          {/* ───────── MEIO E FUNDO ───────── */}
          {tab === "funil" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Meio e fundo</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">Da visita à decisão, e da decisão ao hábito</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Hoje existe um caminho só: anúncio → site → trial de 7 dias com cartão → cobrança. Um caminho
                  serve a um tipo de visitante; todo o resto sai sem deixar rastro.
                </p>
              </header>

              <Section title="Os quatro caminhos">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  {[
                    ["Página de venda", "2–4%", "Para quem já entendeu e quer decidir. Origem: SEO de comparação, indicação. 82% não rolam a página atual — o problema está no hero."],
                    ["VSL", "1–2%", "Para tráfego frio que não entende a categoria. O trecho que mostra as áreas se afetando entre si é o que nenhum concorrente pode fazer."],
                    ["WhatsApp", "8–15%", "Maior conversão, menor escala. Captura quem sairia do checkout. Cada conversa revela a objeção real, hoje desconhecida."],
                    ["App Store direto", "15–25%", "Para quem quer testar antes de ler. Instalar é gesto mais leve que preencher cadastro com cartão."],
                  ].map(([name, rate, desc]) => (
                    <Card key={name}>
                      <div className="flex items-baseline justify-between gap-3">
                        <h4 className="text-[14.5px] font-semibold">{name}</h4>
                        <span className="font-mono text-[11.5px] text-slate-400">{rate}</span>
                      </div>
                      <p className="mt-1.5 text-[13.5px] leading-relaxed text-slate-600">{desc}</p>
                    </Card>
                  ))}
                </div>
              </Section>

              <Section title="Checkout — o gargalo mais caro">
                <Card>
                  {data && (
                    <div className="space-y-1.5">
                      {data.lpFunnel
                        .filter((s) => ["checkout_open", "plan_select", "checkout_abandon"].includes(s.event))
                        .map((s) => {
                          const base = data.lpFunnel.find((x) => x.event === "checkout_open")?.sessions || 1;
                          return (
                            <div key={s.event} className="grid items-center gap-3 sm:grid-cols-[1fr_240px]">
                              <div
                                className={`flex h-[30px] min-w-[58px] items-center rounded-[3px] px-2.5 font-mono text-[12px] font-semibold text-white ${
                                  s.event === "checkout_abandon" ? "bg-rose-500" : "bg-violet-500"
                                }`}
                                style={{ width: `${Math.max((s.sessions / base) * 100, 8)}%` }}
                              >
                                {s.sessions}
                              </div>
                              <div className="text-[12.5px] text-slate-600">{s.label}</div>
                            </div>
                          );
                        })}
                    </div>
                  )}
                  <p className="mt-4 border-t border-slate-100 pt-3.5 font-mono text-[11.5px] leading-relaxed text-slate-500">
                    Poucos chegam a selecionar plano — o atrito é anterior ao preço. A hipótese principal é o
                    cartão exigido antes de qualquer valor entregue.
                  </p>
                </Card>
              </Section>

              <Section title="Ativação — os 7 primeiros dias" note="O erro estrutural provável: apresentar a amplitude do produto na entrada. Seis áreas significam seis decisões e seis oportunidades de desistir.">
                <Table
                  head={
                    <tr>
                      <th className={`${th} w-28`}>Momento</th>
                      <th className={th}>Objetivo</th>
                      <th className={th}>Mecânica</th>
                    </tr>
                  }
                >
                  {[
                    ["Minuto 0–2", "Primeira vitória", "Escolher 1 área, criar 1 hábito, marcar como feito na hora"],
                    ["Minuto 2–3", "Vínculo", "Escolher personagem e quarto grátis"],
                    ["Minuto 3–4", "Canal de lembrete", "Pedir no instante em que o benefício é óbvio — provável maior preditor de retenção"],
                    ["Dia 3", "Diagnóstico", "Pergunta aberta: “como está indo?” — detecta travamento"],
                    ["Dia 5", "Momento “aha”", "Primeiro insight de IA sobre os dados da própria pessoa"],
                    ["Dia 7", "Expansão", "Sugerir a segunda área com base no uso"],
                  ].map((r) => (
                    <tr key={r[0]} className="hover:bg-slate-50">
                      <td className={tdn}>{r[0]}</td>
                      <td className={`${td} font-medium text-slate-900`}>{r[1]}</td>
                      <td className={td}>{r[2]}</td>
                    </tr>
                  ))}
                </Table>
              </Section>
            </section>
          )}

          {/* ───────── EXPERIMENTOS ───────── */}
          {tab === "exp" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Experimentos</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">Fila priorizada</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Nota = (Impacto × Confiança) ÷ Esforço. Com o volume atual, cada teste leva 3 a 4 semanas —
                  cabem cerca de 4 por trimestre, então só cabem apostas grandes.
                </p>
              </header>

              <div className="space-y-2.5">
                {EXPERIMENTS.map((e) => {
                  const isDone = !!done[e.id];
                  const retired = e.kind === "retirado";
                  const tone =
                    e.kind === "ativacao" ? "crit" : e.kind === "receita" ? "good" : e.kind === "funil" ? "acc" : "mut";
                  const kindLabel =
                    e.kind === "ativacao" ? "● Ativação" : e.kind === "receita" ? "◆ Receita" : e.kind === "funil" ? "◆ Funil" : "× Retirado";
                  return (
                    <div
                      key={e.id}
                      className={`rounded-md border p-4 ${
                        retired ? "border-slate-200 bg-slate-50/60" : isDone ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        {!retired && (
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => toggle(e.id)}
                            aria-label={`Marcar ${e.id} como concluído`}
                            className="h-4 w-4 shrink-0 accent-emerald-600"
                          />
                        )}
                        <span className="font-mono text-[11.5px] font-semibold tabular-nums text-slate-500">{e.id}</span>
                        <h4
                          className={`text-[14.5px] font-semibold ${
                            retired ? "text-slate-400 line-through" : isDone ? "text-slate-500 line-through" : "text-slate-900"
                          }`}
                        >
                          {e.title}
                        </h4>
                        <div className="ml-auto flex items-center gap-2">
                          <Badge tone={tone as "crit" | "good" | "acc" | "mut"}>{kindLabel}</Badge>
                          {e.score != null && (
                            <span className="font-mono text-[11.5px] tabular-nums text-slate-500">
                              nota {e.score.toLocaleString("pt-BR")}
                            </span>
                          )}
                          <span className="font-mono text-[11.5px] tabular-nums text-slate-400">sem. {e.week}</span>
                        </div>
                      </div>
                      <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-600">{e.hypothesis}</p>
                      <p className="mt-1.5 font-mono text-[11px] leading-relaxed text-slate-400">
                        Métrica: {e.metric}
                      </p>
                    </div>
                  );
                })}
              </div>

              <Section title="Regras de execução">
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Card>
                    <ul className="space-y-1.5 pl-4 text-[13.5px] leading-relaxed text-slate-700 [&>li]:list-disc">
                      <li><b className="font-semibold">Uma variável por vez</b> — duas mudanças juntas impossibilitam saber qual funcionou</li>
                      <li><b className="font-semibold">Hipótese escrita antes</b> — sem ela, qualquer resultado é racionalizado depois</li>
                      <li><b className="font-semibold">Amostra mínima</b> — 200 sessões por variante, 14 dias</li>
                    </ul>
                  </Card>
                  <Card>
                    <ul className="space-y-1.5 pl-4 text-[13.5px] leading-relaxed text-slate-700 [&>li]:list-disc">
                      <li><b className="font-semibold">Não encerrar cedo</b> — vantagem parcial costuma ser flutuação</li>
                      <li><b className="font-semibold">Registrar resultado negativo</b> — teste que falha economiza o próximo</li>
                      <li><b className="font-semibold">Métrica de guarda sempre</b> — mais cliques com menos vendas é piora</li>
                    </ul>
                  </Card>
                </div>
              </Section>
            </section>
          )}

          {/* ───────── CALENDÁRIO ───────── */}
          {tab === "cal" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Calendário</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">13 semanas, entregas nomeadas</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Regra: nunca mais de 3 frentes simultâneas — mais que isso, nada avança. As marcações ficam
                  salvas neste navegador.
                </p>
                {doneCount > 0 && (
                  <p className="mt-2 font-mono text-[11.5px] text-emerald-700">{doneCount} item(ns) concluído(s)</p>
                )}
              </header>

              {CALENDAR.map((w, wi) => {
                const prevBlock = wi > 0 ? CALENDAR[wi - 1].block : null;
                const showBlock = w.block !== prevBlock;
                return (
                  <React.Fragment key={w.week}>
                    {showBlock && (
                      <div className="mt-7 border-b-2 border-slate-900 pb-2 pt-2">
                        <h4 className="text-[14px] font-semibold tracking-tight">Bloco {w.block}</h4>
                      </div>
                    )}
                    <div className="grid gap-4 border-b border-slate-100 py-3.5 sm:grid-cols-[92px_1fr]">
                      <div className="font-mono text-[11px] leading-relaxed text-slate-400">
                        <b className="block text-[12.5px] font-semibold text-slate-900">{w.week}</b>
                        {w.dates}
                      </div>
                      <ul className="space-y-1.5">
                        {w.items.map((it, i) => {
                          const key = `${w.week}:${i}`;
                          const isDone = !!done[key];
                          return (
                            <li key={key} className="flex items-start gap-2.5">
                              <input
                                type="checkbox"
                                checked={isDone}
                                onChange={() => toggle(key)}
                                aria-label={`Marcar item como concluído: ${it}`}
                                className="mt-[3px] h-3.5 w-3.5 shrink-0 accent-emerald-600"
                              />
                              <span
                                className={`text-[13.5px] leading-relaxed ${
                                  isDone ? "text-slate-400 line-through" : "text-slate-700"
                                }`}
                              >
                                {it}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </React.Fragment>
                );
              })}

              <Section title="Rituais fixos">
                <Table
                  head={
                    <tr>
                      <th className={th}>Ritual</th>
                      <th className={th}>Quando</th>
                      <th className={th}>Duração</th>
                      <th className={th}>Conteúdo</th>
                    </tr>
                  }
                >
                  {[
                    ["Revisão semanal", "Segunda, 9h", "30 min", "Números do funil · publicado vs planejado · travas"],
                    ["Revisão de experimentos", "Quinta", "20 min", "Testes rodando, encerrar ou continuar"],
                    ["Revisão mensal", "1ª segunda", "1 h", "Canais contra critério de morte · realocação"],
                    ["Revisão trimestral", "Semana 13", "2 h", "Metas, mix de canais, trava de mídia paga"],
                  ].map((r) => (
                    <tr key={r[0]} className="hover:bg-slate-50">
                      <td className={`${td} font-medium text-slate-900`}>{r[0]}</td>
                      <td className={td}>{r[1]}</td>
                      <td className={tdn}>{r[2]}</td>
                      <td className={td}>{r[3]}</td>
                    </tr>
                  ))}
                </Table>
              </Section>
            </section>
          )}

          {/* ───────── DOCUMENTOS ───────── */}
          {tab === "docs" && (
            <section>
              <header className="mb-6">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-slate-500">Documentos</p>
                <h2 className="mt-2 text-[26px] font-semibold tracking-tight">28 arquivos em 6 blocos</h2>
                <p className="mt-2.5 max-w-[68ch] text-[15px] leading-relaxed text-slate-600">
                  Repositório em{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12.5px]">
                    /home/ubuntu/lumeon_mkt/
                  </code>
                  . Documento desatualizado é pior que documento inexistente — se um número muda, atualizar no
                  dia.
                </p>
              </header>

              {DOCS.map((g) => (
                <div key={g.group} className="mb-6">
                  <div className="mb-2.5 flex items-baseline gap-2.5">
                    <h4 className="text-[14px] font-semibold tracking-tight">{g.group}</h4>
                    <span className="font-mono text-[11px] text-slate-400">{g.files.length} documentos</span>
                  </div>
                  <div className="grid gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-3">
                    {g.files.map((f) => (
                      <div key={f.name} className="bg-white px-3.5 py-2.5">
                        <div className="break-all font-mono text-[12px] text-violet-700">{f.name}</div>
                        <div className="mt-0.5 text-[12.5px] leading-snug text-slate-500">{f.desc}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <Section title="Métricas de governo" note="Sete números determinam decisão. O resto é diagnóstico.">
                <Table
                  head={
                    <tr>
                      <th className={`${th} w-8`}>#</th>
                      <th className={th}>Métrica</th>
                      <th className={th}>Hoje</th>
                      <th className={th}>90 dias</th>
                      <th className={th}>Frequência</th>
                    </tr>
                  }
                >
                  {GOVERNANCE_METRICS.map((m) => {
                    const live: Record<number, string> = {
                      1: o ? brl(o.mrrCents) : "—",
                      2: o ? String(o.payingUsers) : "—",
                      3: funnelRate == null ? "—" : pctStr(funnelRate),
                      4: o?.avgLifetimeDays ? `${o.avgLifetimeDays} d` : "—",
                      5: "R$ 501",
                      6: "—",
                      7: "R$ 41",
                    };
                    return (
                      <tr key={m.n} className="hover:bg-slate-50">
                        <td className={tdn}>{m.n}</td>
                        <td className={`${td} font-medium text-slate-900`}>{m.label}</td>
                        <td className={tdn}>{live[m.n]}</td>
                        <td className={tdn}>{m.target}</td>
                        <td className={`${td} text-slate-400`}>{m.freq}</td>
                      </tr>
                    );
                  })}
                </Table>
                <p className="mt-3 font-mono text-[11.5px] leading-relaxed text-slate-500">
                  Toda métrica que envolve dinheiro é calculada contra o PostgreSQL. O pixel conta eventos
                  declarados; o banco conta clientes que existem.
                </p>
              </Section>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
