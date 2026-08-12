// Diagnóstico de criativo POR MÉTRICAS (sem visão). Lê o funil de retenção do
// vídeo + CTR + conversão pós-clique e conclui, de forma determinística, se o
// HOOK, o CORPO e o CTA estão fortes/médios/fracos — e onde a audiência cai.
// Custo zero de IA. A camada de texto (ai-ad-analysis.ts) só verbaliza isto.

export interface AdMetrics {
  impressions: number;
  spendBrl: number;
  video3s: number;
  videoPlays: number;
  videoP25: number;
  videoP50: number;
  videoP75: number;
  videoP95: number;
  videoP100: number;
  videoThruplay: number;
  videoAvgSec: number;
  linkClicks: number;
  outboundClicks: number;
  ctr: number; // % geral
  linkCtr: number; // % de link
  landingViews: number;
  initiateCheckout: number;
  purchases: number;
}

export interface Benchmarks {
  // medianas da conta/locale para calibrar (opcionais)
  hookRate?: number; // video3s/impressions (0-1)
  linkCtr?: number; // %
}

export type Verdict = "strong" | "medium" | "weak" | "unknown";

export interface ComponentResult {
  score: number; // 0-100
  verdict: Verdict;
  value: number | null; // valor bruto da métrica-chave
  label: string; // ex.: "34% hook rate"
  note: string; // conclusão acionável
}

export interface CreativeDiagnosis {
  significant: boolean;
  isVideo: boolean;
  hook: ComponentResult;
  body: ComponentResult;
  cta: ComponentResult;
  dropPoint: string | null; // ex.: "3s→25%"
  retention: { stage: string; rate: number }[]; // % relativo a quem viu 3s
  overall: number; // 0-100
  headline: string; // conclusão de uma linha
  adjustments: string[]; // sugestões concretas
}

export interface DiagnosisThresholds {
  minImpressions: number;
  minSpendBrl: number;
  hook: { weak: number; strong: number }; // hook rate (0-1)
  hookStatic: { weak: number; strong: number }; // linkCtr % para estático
  hold: { weak: number; strong: number }; // p50/3s (0-1)
  linkCtr: { weak: number; strong: number }; // %
}

// Calibrado ao real do Lumeon (CTR vencedor ~2,93%, CAC-alvo R$30).
export const DEFAULT_THRESHOLDS: DiagnosisThresholds = {
  minImpressions: 1000,
  minSpendBrl: 50,
  hook: { weak: 0.2, strong: 0.3 },
  hookStatic: { weak: 1.0, strong: 2.5 },
  hold: { weak: 0.25, strong: 0.5 },
  linkCtr: { weak: 0.8, strong: 2.0 },
};

function pct(n: number): number {
  return Math.round(n * 1000) / 10; // 0-1 -> %.1
}

function verdictOf(score: number): Verdict {
  if (score < 45) return "weak";
  if (score < 70) return "medium";
  return "strong";
}

// Mapa piecewise: weakMax -> 40, strongMin -> 75, e satura em 100.
function scoreFrom(v: number, weakMax: number, strongMin: number): number {
  if (v <= 0) return 0;
  if (v <= weakMax) return Math.round((v / weakMax) * 40);
  if (v < strongMin) return Math.round(40 + ((v - weakMax) / (strongMin - weakMax)) * 30);
  const cap = strongMin * 1.8;
  return Math.min(100, Math.round(75 + ((v - strongMin) / (cap - strongMin)) * 25));
}

export function diagnoseCreative(
  metrics: AdMetrics,
  isVideo: boolean,
  benchmarks: Benchmarks = {},
  thresholds: DiagnosisThresholds = DEFAULT_THRESHOLDS,
): CreativeDiagnosis {
  const significant =
    metrics.impressions >= thresholds.minImpressions && metrics.spendBrl >= thresholds.minSpendBrl;

  const unknown = (label: string): ComponentResult => ({
    score: 0, verdict: "unknown", value: null, label, note: "Dados insuficientes para concluir.",
  });

  // ---- HOOK -------------------------------------------------------------
  let hook: ComponentResult;
  if (isVideo && metrics.impressions > 0) {
    const hookRate = metrics.video3s / metrics.impressions;
    // calibração: se houver mediana da conta, desloca os limites.
    const bench = benchmarks.hookRate;
    const weak = bench ? Math.max(thresholds.hook.weak, bench * 0.7) : thresholds.hook.weak;
    const strong = bench ? Math.max(thresholds.hook.strong, bench * 1.1) : thresholds.hook.strong;
    const score = scoreFrom(hookRate, weak, strong);
    const verdict = verdictOf(score);
    hook = {
      score, verdict, value: hookRate, label: `${pct(hookRate)}% passam dos 3s`,
      note:
        verdict === "weak"
          ? `Só ${pct(hookRate)}% passam dos 3s — a abertura não prende. Troque os primeiros 3s (gancho mais forte/visual de impacto).`
          : verdict === "medium"
            ? `Hook ok (${pct(hookRate)}%), mas há espaço — teste uma abertura mais direta.`
            : `Hook forte (${pct(hookRate)}%) — a abertura está segurando. Mantenha.`,
    };
  } else if (!isVideo && metrics.impressions > 0) {
    const v = metrics.linkCtr || metrics.ctr;
    const score = scoreFrom(v, thresholds.hookStatic.weak, thresholds.hookStatic.strong);
    const verdict = verdictOf(score);
    hook = {
      score, verdict, value: v, label: `${v.toFixed(2)}% CTR`,
      note:
        verdict === "weak"
          ? `CTR baixo (${v.toFixed(2)}%) — imagem/headline não chama atenção. Teste novo visual e headline.`
          : verdict === "medium"
            ? `CTR mediano (${v.toFixed(2)}%) — dá pra melhorar o visual/headline.`
            : `Visual/headline forte (${v.toFixed(2)}% CTR).`,
    };
  } else {
    hook = unknown("sem hook");
  }

  // ---- CORPO (curva de retenção) ----------------------------------------
  let body: ComponentResult;
  let dropPoint: string | null = null;
  const retention: { stage: string; rate: number }[] = [];
  if (isVideo && metrics.video3s > 0) {
    const base = metrics.video3s;
    const stages: [string, number][] = [
      ["3s", metrics.video3s],
      ["25%", metrics.videoP25],
      ["50%", metrics.videoP50],
      ["75%", metrics.videoP75],
      ["95%", metrics.videoP95],
      ["100%", metrics.videoP100],
    ];
    for (const [name, val] of stages) retention.push({ stage: name, rate: Math.round((val / base) * 1000) / 10 });

    // maior queda relativa entre estágios consecutivos
    let maxDrop = 0;
    for (let i = 1; i < stages.length; i++) {
      const prev = stages[i - 1][1];
      const cur = stages[i][1];
      if (prev > 0) {
        const drop = (prev - cur) / prev;
        if (drop > maxDrop) {
          maxDrop = drop;
          dropPoint = `${stages[i - 1][0]}→${stages[i][0]}`;
        }
      }
    }

    const hold = metrics.videoP50 / base; // % de quem viu 3s e chegou à metade
    const score = scoreFrom(hold, thresholds.hold.weak, thresholds.hold.strong);
    const verdict = verdictOf(score);
    body = {
      score, verdict, value: hold, label: `${pct(hold)}% chegam à metade`,
      note:
        verdict === "weak"
          ? `Corpo arrasta: maior queda em ${dropPoint ?? "meio"} (só ${pct(hold)}% chegam à metade). Encurte/reordene a parte que perde a audiência.`
          : verdict === "medium"
            ? `Retenção mediana (${pct(hold)}% à metade). Maior queda em ${dropPoint ?? "meio"} — vale apertar essa parte.`
            : `Corpo segura bem (${pct(hold)}% à metade).`,
    };
  } else if (!isVideo) {
    body = { score: 0, verdict: "unknown", value: null, label: "estático", note: "Estático não tem curva de retenção — corpo avaliado pelo CTA." };
  } else {
    body = unknown("sem corpo");
  }

  // ---- CTA --------------------------------------------------------------
  let cta: ComponentResult;
  if (metrics.impressions > 0) {
    const linkCtr = metrics.linkCtr || metrics.ctr;
    const score = scoreFrom(linkCtr, thresholds.linkCtr.weak, thresholds.linkCtr.strong);
    const verdict = verdictOf(score);
    const holdGood = isVideo && metrics.video3s > 0 && metrics.videoP50 / metrics.video3s >= thresholds.hold.strong;
    const cvr = metrics.linkClicks > 0 ? metrics.purchases / metrics.linkClicks : 0;
    const convNote =
      metrics.linkClicks >= 30 && metrics.purchases === 0
        ? " Cliques sem compra → oferta/LP desalinhada com a promessa."
        : "";
    cta = {
      score, verdict, value: linkCtr, label: `${linkCtr.toFixed(2)}% CTR-link`,
      note:
        (verdict === "weak"
          ? holdGood
            ? `Prende mas não converte clique (${linkCtr.toFixed(2)}% CTR-link) — CTA fraco. Deixe a ação explícita/urgente.`
            : `CTR-link baixo (${linkCtr.toFixed(2)}%) — reforce o CTA (verbo claro + benefício).`
          : verdict === "medium"
            ? `CTA mediano (${linkCtr.toFixed(2)}% CTR-link). Teste outra chamada.`
            : `CTA forte (${linkCtr.toFixed(2)}% CTR-link).`) + (cvr > 0 ? "" : convNote),
    };
  } else {
    cta = unknown("sem CTA");
  }

  // ---- composição -------------------------------------------------------
  const parts = [
    { r: hook, w: 0.4 },
    { r: body, w: body.verdict === "unknown" ? 0 : 0.3 },
    { r: cta, w: 0.3 },
  ].filter((p) => p.r.verdict !== "unknown" && p.w > 0);
  const wsum = parts.reduce((s, p) => s + p.w, 0) || 1;
  const overall = Math.round(parts.reduce((s, p) => s + p.r.score * p.w, 0) / wsum);

  // conclusão = componente mais fraco com significância
  const ranked = [
    { name: "hook", r: hook },
    { name: "corpo", r: body },
    { name: "CTA", r: cta },
  ]
    .filter((x) => x.r.verdict !== "unknown")
    .sort((a, b) => a.r.score - b.r.score);

  const headline = !significant
    ? "Sem volume suficiente para conclusão confiável (precisa de mais impressões/gasto)."
    : ranked.length === 0
      ? "Sem métricas para diagnosticar."
      : ranked[0].r.verdict === "strong"
        ? "Criativo redondo — hook, corpo e CTA estão bons. Candidato a escalar."
        : `${ranked[0].name === "hook" ? "Hook" : ranked[0].name === "corpo" ? "Corpo" : "CTA"} é o elo fraco. ${ranked[0].r.note}`;

  const adjustments = ranked
    .filter((x) => x.r.verdict === "weak")
    .map((x) => x.r.note);

  return {
    significant, isVideo, hook, body, cta, dropPoint, retention, overall, headline, adjustments,
  };
}
