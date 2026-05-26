"use client";

import { useTranslations } from "next-intl";
import { X, Brain, TrendingUp, TrendingDown, Minus, PieChart, BarChart3, Target, Puzzle, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface MealAnalysisResult {
  diagnostico: { titulo: string; texto: string };
  qualidade: { tendencia: "melhorando" | "estavel" | "piorando"; texto: string };
  macros: Array<{ titulo: string; descricao: string; status: "adequado" | "atencao" | "critico" }>;
  padroes: Array<{ titulo: string; descricao: string }>;
  sugestoes: Array<{ titulo: string; descricao: string; prioridade: "alta" | "media" | "baixa" }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

interface MealsAiAnalysisModalProps {
  analysis: MealAnalysisResult;
  onClose: () => void;
}

const PRIORITY_STYLES = {
  alta: { bg: "bg-red-500/10", text: "text-red-400", border: "border-red-500/30", labelKey: "aiModal.priority.high" },
  media: { bg: "bg-yellow-500/10", text: "text-yellow-400", border: "border-yellow-500/30", labelKey: "aiModal.priority.medium" },
  baixa: { bg: "bg-green-500/10", text: "text-green-400", border: "border-green-500/30", labelKey: "aiModal.priority.low" },
};

const MACRO_STATUS_STYLES = {
  adequado: { bg: "bg-green-500/10", text: "text-green-400", border: "border-green-500/30", labelKey: "aiModal.macroStatus.adequate" },
  atencao: { bg: "bg-yellow-500/10", text: "text-yellow-400", border: "border-yellow-500/30", labelKey: "aiModal.macroStatus.attention" },
  critico: { bg: "bg-red-500/10", text: "text-red-400", border: "border-red-500/30", labelKey: "aiModal.macroStatus.critical" },
};

const TREND_CONFIG = {
  melhorando: { icon: TrendingUp, color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/20", labelKey: "aiModal.trend.improving" },
  estavel: { icon: Minus, color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/20", labelKey: "aiModal.trend.stable" },
  piorando: { icon: TrendingDown, color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20", labelKey: "aiModal.trend.worsening" },
};

export function MealsAiAnalysisModal({ analysis, onClose }: MealsAiAnalysisModalProps) {
  const t = useTranslations("meals");
  const trend = TREND_CONFIG[analysis.qualidade.tendencia] || TREND_CONFIG.estavel;
  const TrendIcon = trend.icon;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-green-400" />
            <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("aiModal.title")}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Diagnóstico */}
          <Section icon={<Brain className="w-4 h-4 text-purple-400" />} title={t("aiModal.diagnosis")}>
            <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
              <p className="text-xs font-medium text-purple-300 mb-1">{analysis.diagnostico.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.diagnostico.texto}</p>
            </div>
          </Section>

          {/* Tendência de Qualidade */}
          <Section icon={<TrendIcon className={cn("w-4 h-4", trend.color)} />} title={t("aiModal.qualityTrend")}>
            <div className={cn("p-3 rounded-lg border", trend.bg, trend.border)}>
              <div className="flex items-center gap-2 mb-1">
                <span className={cn("text-xs font-bold px-2 py-0.5 rounded-full", trend.bg, trend.color)}>
                  {t(trend.labelKey)}
                </span>
              </div>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.qualidade.texto}</p>
            </div>
          </Section>

          {/* Análise de Macros */}
          {analysis.macros.length > 0 && (
            <Section icon={<PieChart className="w-4 h-4 text-blue-400" />} title={t("aiModal.macrosAnalysis")}>
              <div className="space-y-2">
                {analysis.macros.map((m, i) => {
                  const style = MACRO_STATUS_STYLES[m.status] || MACRO_STATUS_STYLES.atencao;
                  return (
                    <div key={i} className={cn("p-2.5 rounded-lg bg-zinc-800/60 border", style.border)}>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-medium text-zinc-200">{m.titulo}</p>
                        <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full font-medium", style.bg, style.text)}>
                          {t(style.labelKey)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{m.descricao}</p>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Padrões Alimentares */}
          {analysis.padroes.length > 0 && (
            <Section icon={<BarChart3 className="w-4 h-4 text-blue-400" />} title={t("aiModal.eatingPatterns")}>
              <div className="space-y-2">
                {analysis.padroes.map((p, i) => (
                  <ItemCard key={i} titulo={p.titulo} descricao={p.descricao} borderColor="border-blue-500/20" />
                ))}
              </div>
            </Section>
          )}

          {/* Sugestões */}
          {analysis.sugestoes.length > 0 && (
            <Section icon={<Target className="w-4 h-4 text-primary-400" />} title={t("aiModal.practicalSuggestions")}>
              <div className="space-y-2">
                {analysis.sugestoes.map((s, i) => {
                  const style = PRIORITY_STYLES[s.prioridade] || PRIORITY_STYLES.media;
                  return (
                    <div key={i} className={cn("p-2.5 rounded-lg bg-zinc-800/60 border", style.border)}>
                      <div className="flex items-center justify-between mb-1">
                        <p className="text-xs font-medium text-zinc-200">{s.titulo}</p>
                        <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full font-medium", style.bg, style.text)}>
                          {t(style.labelKey)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{s.descricao}</p>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Próximo Passo */}
          <Section icon={<Puzzle className="w-4 h-4 text-primary-400" />} title={t("aiModal.nextStep")}>
            <div className="p-3 rounded-lg bg-primary-500/5 border-2 border-primary-500/30">
              <p className="text-xs font-semibold text-primary-300 mb-1">{analysis.proximoPasso.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.proximoPasso.descricao}</p>
            </div>
          </Section>

          {/* Footer */}
          <div className="pt-2 pb-1 space-y-2">
            <p className="text-[11px] text-zinc-500 italic text-center">
              &ldquo;{analysis.resumoEmUmaFrase}&rdquo;
            </p>
            <p className="text-[9px] text-zinc-700 text-center">
              {t("aiModal.disclaimer")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

// --- Helper Components ---

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        {icon}
        <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ItemCard({
  titulo,
  descricao,
  borderColor = "border-zinc-700/50",
}: {
  titulo: string;
  descricao: string;
  borderColor?: string;
}) {
  return (
    <div className={cn("p-2.5 rounded-lg bg-zinc-800/60 border", borderColor)}>
      <p className="text-xs font-medium text-zinc-200 mb-0.5">{titulo}</p>
      <p className="text-xs text-zinc-400 leading-relaxed">{descricao}</p>
    </div>
  );
}
