"use client";

import { useTranslations } from "next-intl";
import { X, Brain, Zap, Calendar, AlertTriangle, HeartPulse, Lightbulb, Target, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface MonthHabitsAnalysisResult {
  resumoEmUmaFrase: string;
  pontosFortesDoMes: Array<{ titulo: string; descricao: string }>;
  pontosDeAtencao: Array<{ titulo: string; descricao: string }>;
  habitoDestaque: { titulo: string; descricao: string };
  padraoSemanal: { titulo: string; descricao: string };
  riscoDeStreak: { titulo: string; descricao: string };
  dicaPersonalizada: { titulo: string; descricao: string };
  /** Só existe para quem tem wearable conectado e 21+ dias de dados pareados. */
  correlacaoDestaque?: { titulo: string; descricao: string } | null;
}

interface MonthAiModalProps {
  analysis: MonthHabitsAnalysisResult;
  onClose: () => void;
}

export function MonthAiModal({ analysis, onClose }: MonthAiModalProps) {
  const t = useTranslations("habits");
  const tCommon = useTranslations("common");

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
            <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("insightsTitle")}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Sinal cruzado — o único insight aqui que vem de fora do app */}
          {analysis.correlacaoDestaque && (
            <Section
              icon={<HeartPulse className="w-4 h-4 text-teal-400" />}
              title={t("sectionCorrelation")}
            >
              <div className="p-3 rounded-lg bg-teal-500/5 border border-teal-500/20">
                <p className="text-xs font-medium text-teal-300 mb-1">
                  {analysis.correlacaoDestaque.titulo}
                </p>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  {analysis.correlacaoDestaque.descricao}
                </p>
              </div>
            </Section>
          )}

          {/* Pontos Fortes */}
          {analysis.pontosFortesDoMes.length > 0 && (
            <Section icon={<Sparkles className="w-4 h-4 text-green-400" />} title={t("sectionStrengths")}>
              <div className="space-y-2">
                {analysis.pontosFortesDoMes.map((p, i) => (
                  <ItemCard key={i} titulo={p.titulo} descricao={p.descricao} borderColor="border-green-500/20" />
                ))}
              </div>
            </Section>
          )}

          {/* Pontos de Atenção */}
          {analysis.pontosDeAtencao.length > 0 && (
            <Section icon={<AlertTriangle className="w-4 h-4 text-amber-400" />} title={t("sectionAttention")}>
              <div className="space-y-2">
                {analysis.pontosDeAtencao.map((p, i) => (
                  <ItemCard key={i} titulo={p.titulo} descricao={p.descricao} borderColor="border-amber-500/20" />
                ))}
              </div>
            </Section>
          )}

          {/* Hábito Destaque */}
          <Section icon={<Brain className="w-4 h-4 text-purple-400" />} title={t("sectionHighlight")}>
            <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
              <p className="text-xs font-medium text-purple-300 mb-1">{analysis.habitoDestaque.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.habitoDestaque.descricao}</p>
            </div>
          </Section>

          {/* Padrão Semanal */}
          <Section icon={<Calendar className="w-4 h-4 text-blue-400" />} title={t("sectionWeeklyPattern")}>
            <div className="p-3 rounded-lg bg-blue-500/5 border border-blue-500/20">
              <p className="text-xs font-medium text-blue-300 mb-1">{analysis.padraoSemanal.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.padraoSemanal.descricao}</p>
            </div>
          </Section>

          {/* Risco de Streak */}
          <Section icon={<Zap className="w-4 h-4 text-orange-400" />} title={t("sectionStreakStatus")}>
            <div className="p-3 rounded-lg bg-orange-500/5 border border-orange-500/20">
              <p className="text-xs font-medium text-orange-300 mb-1">{analysis.riscoDeStreak.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.riscoDeStreak.descricao}</p>
            </div>
          </Section>

          {/* Dica Personalizada */}
          <Section icon={<Target className="w-4 h-4 text-primary-400" />} title={t("sectionTip")}>
            <div className="p-3 rounded-lg bg-primary-500/5 border-2 border-primary-500/30">
              <p className="text-xs font-semibold text-primary-300 mb-1">{analysis.dicaPersonalizada.titulo}</p>
              <p className="text-xs text-zinc-300 leading-relaxed">{analysis.dicaPersonalizada.descricao}</p>
            </div>
          </Section>

          {/* Footer */}
          <div className="pt-2 pb-1 space-y-2">
            <p className="text-[11px] text-zinc-500 italic text-center">
              &ldquo;{analysis.resumoEmUmaFrase}&rdquo;
            </p>
            <p className="text-[10px] text-zinc-700 text-center">
              {t("aiGeneratedNote")}
            </p>
          </div>

          {/* Botão Fechar */}
          <button
            onClick={onClose}
            className="w-full py-3 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
          >
            {tCommon("close")}
          </button>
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
        <h3 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ItemCard({ titulo, descricao, borderColor = "border-zinc-700/50" }: { titulo: string; descricao: string; borderColor?: string }) {
  return (
    <div className={cn("p-2.5 rounded-lg bg-zinc-800/60 border", borderColor)}>
      <p className="text-xs font-medium text-zinc-200 mb-0.5">{titulo}</p>
      <p className="text-xs text-zinc-400 leading-relaxed">{descricao}</p>
    </div>
  );
}
