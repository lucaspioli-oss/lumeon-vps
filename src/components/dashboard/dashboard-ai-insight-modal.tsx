"use client";

import { useTranslations } from "next-intl";
import { X, Brain, Sparkles, Target, Puzzle, Link2, Zap, DollarSign, UtensilsCrossed, ListChecks, Droplets } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardAnalysisResult {
  scoreGeral: number;
  diagnostico: { titulo: string; texto: string };
  destaques: Array<{
    area: "habitos" | "financas" | "alimentacao" | "tarefas" | "agua";
    titulo: string;
    descricao: string;
    tipo: "positivo" | "atencao" | "neutro";
  }>;
  correlacoes: Array<{ titulo: string; descricao: string }>;
  sugestoesDia: Array<{ titulo: string; descricao: string }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

interface DashboardAiInsightModalProps {
  analysis: DashboardAnalysisResult;
  onClose: () => void;
}

const AREA_CONFIG = {
  habitos: { icon: Zap, color: "text-orange-400", border: "border-orange-500/20" },
  financas: { icon: DollarSign, color: "text-green-400", border: "border-green-500/20" },
  alimentacao: { icon: UtensilsCrossed, color: "text-emerald-400", border: "border-emerald-500/20" },
  tarefas: { icon: ListChecks, color: "text-blue-400", border: "border-blue-500/20" },
  agua: { icon: Droplets, color: "text-cyan-400", border: "border-cyan-500/20" },
};

const TIPO_STYLES = {
  positivo: { bg: "bg-green-500/10", text: "text-green-400" },
  atencao: { bg: "bg-orange-500/10", text: "text-orange-400" },
  neutro: { bg: "bg-zinc-500/10", text: "text-zinc-400" },
};

function ScoreGauge({ score }: { score: number }) {
  const t = useTranslations("dashboard");
  const color = score >= 70 ? "text-green-400" : score >= 40 ? "text-yellow-400" : "text-red-400";
  const bgColor = score >= 70 ? "from-green-500/20" : score >= 40 ? "from-yellow-500/20" : "from-red-500/20";

  return (
    <div className={cn("flex items-center justify-center gap-4 p-4 rounded-xl bg-gradient-to-r to-transparent", bgColor)}>
      <div className="relative w-20 h-20">
        <svg viewBox="0 0 36 36" className="w-full h-full -rotate-90">
          <circle cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="2" className="text-zinc-200 dark:text-zinc-800" />
          <circle
            cx="18" cy="18" r="15.9" fill="none" stroke="currentColor" strokeWidth="2.5"
            strokeDasharray={`${score} ${100 - score}`}
            strokeLinecap="round"
            className={color}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className={cn("text-xl font-bold", color)}>{score}</span>
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{t("aiModal.scoreGeneral")}</p>
        <p className="text-xs text-zinc-400">
          {score >= 80 ? t("aiModal.scoreExcellent") : score >= 60 ? t("aiModal.scoreGood") : score >= 40 ? t("aiModal.scoreFair") : t("aiModal.scoreNeedsAttention")}
        </p>
      </div>
    </div>
  );
}

export function DashboardAiInsightModal({ analysis, onClose }: DashboardAiInsightModalProps) {
  const t = useTranslations("dashboard");
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-400" />
            <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("aiModal.title")}</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Score */}
          <ScoreGauge score={analysis.scoreGeral} />

          {/* Diagnóstico */}
          <Section icon={<Brain className="w-4 h-4 text-purple-400" />} title={t("aiModal.diagnosis")}>
            <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
              <p className="text-xs font-medium text-purple-300 mb-1">{analysis.diagnostico.titulo}</p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{analysis.diagnostico.texto}</p>
            </div>
          </Section>

          {/* Destaques por Área */}
          {analysis.destaques.length > 0 && (
            <Section icon={<Sparkles className="w-4 h-4 text-primary-400" />} title={t("aiModal.highlights")}>
              <div className="space-y-2">
                {analysis.destaques.map((d, i) => {
                  const area = AREA_CONFIG[d.area] || AREA_CONFIG.habitos;
                  const tipo = TIPO_STYLES[d.tipo] || TIPO_STYLES.neutro;
                  const tipoKey = TIPO_STYLES[d.tipo] ? d.tipo : "neutro";
                  const AreaIcon = area.icon;
                  return (
                    <div key={i} className={cn("p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border", area.border)}>
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center gap-1.5">
                          <AreaIcon className={cn("w-3.5 h-3.5", area.color)} />
                          <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">{d.titulo}</p>
                        </div>
                        <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full font-medium", tipo.bg, tipo.text)}>
                          {t(`aiModal.types.${tipoKey}`)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed">{d.descricao}</p>
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {/* Correlações Cross-Domain */}
          {analysis.correlacoes.length > 0 && (
            <Section icon={<Link2 className="w-4 h-4 text-cyan-400" />} title={t("aiModal.correlations")}>
              <div className="space-y-2">
                {analysis.correlacoes.map((c, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-cyan-500/5 border border-cyan-500/20">
                    <p className="text-xs font-medium text-cyan-300 mb-0.5">{c.titulo}</p>
                    <p className="text-xs text-zinc-400 leading-relaxed">{c.descricao}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Sugestões para Hoje */}
          {analysis.sugestoesDia.length > 0 && (
            <Section icon={<Target className="w-4 h-4 text-primary-400" />} title={t("aiModal.suggestionsToday")}>
              <div className="space-y-2">
                {analysis.sugestoesDia.map((s, i) => (
                  <div key={i} className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border border-primary-500/20">
                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200 mb-0.5">{s.titulo}</p>
                    <p className="text-xs text-zinc-400 leading-relaxed">{s.descricao}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* Próximo Passo */}
          <Section icon={<Puzzle className="w-4 h-4 text-primary-400" />} title={t("aiModal.nextStep")}>
            <div className="p-3 rounded-lg bg-primary-500/5 border-2 border-primary-500/30">
              <p className="text-xs font-semibold text-primary-300 mb-1">{analysis.proximoPasso.titulo}</p>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{analysis.proximoPasso.descricao}</p>
            </div>
          </Section>

          {/* Footer */}
          <div className="pt-2 pb-1 space-y-2">
            <p className="text-[11px] text-zinc-500 italic text-center">
              &ldquo;{analysis.resumoEmUmaFrase}&rdquo;
            </p>
            <p className="text-[9px] text-zinc-700 text-center">
              {t("aiModal.footerNote")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-1.5 mb-2">
        {icon}
        <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}
