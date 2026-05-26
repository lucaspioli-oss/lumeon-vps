"use client";

import { useState, useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { X, Sparkles, AlertTriangle, Brain, BarChart3, AlertCircle, CheckCircle2, Target, Puzzle } from "lucide-react";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface AnalysisResult {
  diagnostico: { titulo: string; texto: string };
  padroes: Array<{ titulo: string; descricao: string }>;
  atencao: Array<{ titulo: string; descricao: string }>;
  positivos: Array<{ titulo: string; descricao: string }>;
  recomendacoes: Array<{ titulo: string; descricao: string; prioridade: "alta" | "media" | "baixa" }>;
  proximoPasso: { titulo: string; descricao: string };
  resumoEmUmaFrase: string;
}

interface AiAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const LOADING_KEYS = [
  "aiAnalysis.loading1",
  "aiAnalysis.loading2",
  "aiAnalysis.loading3",
  "aiAnalysis.loading4",
  "aiAnalysis.loading5",
] as const;

const PRIORITY_STYLES = {
  alta: { bg: "bg-red-500/10", text: "text-red-400", border: "border-red-500/30", labelKey: "aiAnalysis.priorityHigh" },
  media: { bg: "bg-yellow-500/10", text: "text-yellow-400", border: "border-yellow-500/30", labelKey: "aiAnalysis.priorityMedium" },
  baixa: { bg: "bg-green-500/10", text: "text-green-400", border: "border-green-500/30", labelKey: "aiAnalysis.priorityLow" },
} as const;

export function AiAnalysisModal({ isOpen, onClose }: AiAnalysisModalProps) {
  const t = useTranslations("finance");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  const [cached, setCached] = useState(false);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isOpen && !analysis && !loading && !error) {
      fetchAnalysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (loading) {
      setLoadingMsgIdx(0);
      intervalRef.current = setInterval(() => {
        setLoadingMsgIdx((prev) => (prev + 1) % LOADING_KEYS.length);
      }, 2500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [loading]);

  const fetchAnalysis = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/ai-analysis", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        if (data.error === "insufficient_data") {
          setError(data.message || t("aiAnalysis.insufficientData"));
        } else if (data.error === "rate_limited") {
          setError(data.message || t("aiAnalysis.rateLimited"));
        } else {
          setError(t("aiAnalysis.generateError"));
        }
        return;
      }

      setAnalysis(data.analysis);
      setCached(data.cached || false);
    } catch {
      setError(t("aiAnalysis.connectionError"));
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    onClose();
    // Reset state after animation
    setTimeout(() => {
      setAnalysis(null);
      setError(null);
      setCached(false);
    }, 300);
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
    >
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary-400" />
            <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("aiAnalysis.title")}</h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Loading State */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <div className="relative">
                <DotSpinner size="lg" className="text-primary-400" />
                <Sparkles className="w-4 h-4 text-primary-300 absolute -top-1 -right-1 animate-pulse" />
              </div>
              <p className="text-sm text-zinc-400 text-center animate-pulse">
                {t(LOADING_KEYS[loadingMsgIdx])}
              </p>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="flex flex-col items-center justify-center py-12 gap-4">
              <AlertTriangle className="w-10 h-10 text-yellow-500/60" />
              <p className="text-sm text-zinc-400 text-center max-w-xs">{error}</p>
              <button
                onClick={fetchAnalysis}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 transition-colors"
              >
                {t("aiAnalysis.retry")}
              </button>
            </div>
          )}

          {/* Success State */}
          {analysis && !loading && (
            <>
              {/* Cached indicator */}
              {cached && (
                <p className="text-[10px] text-zinc-600 text-center">
                  {t("aiAnalysis.cachedNote")}
                </p>
              )}

              {/* 🧠 Diagnóstico Geral */}
              <Section
                icon={<Brain className="w-4 h-4 text-purple-400" />}
                title={t("aiAnalysis.diagnosis")}
              >
                <div className="p-3 rounded-lg bg-purple-500/5 border border-purple-500/20">
                  <p className="text-xs font-medium text-purple-600 dark:text-purple-300 mb-1">{analysis.diagnostico.titulo}</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{analysis.diagnostico.texto}</p>
                </div>
              </Section>

              {/* 📊 Principais Padrões */}
              {analysis.padroes.length > 0 && (
                <Section
                  icon={<BarChart3 className="w-4 h-4 text-blue-400" />}
                  title={t("aiAnalysis.patterns")}
                >
                  <div className="space-y-2">
                    {analysis.padroes.map((p, i) => (
                      <ItemCard key={i} titulo={p.titulo} descricao={p.descricao} borderColor="border-blue-500/20" />
                    ))}
                  </div>
                </Section>
              )}

              {/* ⚠️ Pontos de Atenção */}
              {analysis.atencao.length > 0 && (
                <Section
                  icon={<AlertCircle className="w-4 h-4 text-orange-400" />}
                  title={t("aiAnalysis.attention")}
                >
                  <div className="space-y-2">
                    {analysis.atencao.map((a, i) => (
                      <ItemCard key={i} titulo={a.titulo} descricao={a.descricao} borderColor="border-orange-500/20" titleColor="text-orange-600 dark:text-orange-300" />
                    ))}
                  </div>
                </Section>
              )}

              {/* ✅ Pontos Positivos */}
              {analysis.positivos.length > 0 && (
                <Section
                  icon={<CheckCircle2 className="w-4 h-4 text-green-400" />}
                  title={t("aiAnalysis.positives")}
                >
                  <div className="space-y-2">
                    {analysis.positivos.map((p, i) => (
                      <ItemCard key={i} titulo={p.titulo} descricao={p.descricao} borderColor="border-green-500/20" titleColor="text-green-600 dark:text-green-300" />
                    ))}
                  </div>
                </Section>
              )}

              {/* 🎯 Recomendações Práticas */}
              {analysis.recomendacoes.length > 0 && (
                <Section
                  icon={<Target className="w-4 h-4 text-primary-400" />}
                  title={t("aiAnalysis.recommendations")}
                >
                  <div className="space-y-2">
                    {analysis.recomendacoes.map((r, i) => {
                      const style = PRIORITY_STYLES[r.prioridade] || PRIORITY_STYLES.media;
                      return (
                        <div key={i} className={cn("p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border", style.border)}>
                          <div className="flex items-center justify-between mb-1">
                            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">{r.titulo}</p>
                            <span className={cn("text-[9px] px-1.5 py-0.5 rounded-full font-medium", style.bg, style.text)}>
                              {t(style.labelKey)}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-400 leading-relaxed">{r.descricao}</p>
                        </div>
                      );
                    })}
                  </div>
                </Section>
              )}

              {/* 🧩 Próximo Passo */}
              <Section
                icon={<Puzzle className="w-4 h-4 text-primary-400" />}
                title={t("aiAnalysis.nextStep")}
              >
                <div className="p-3 rounded-lg bg-primary-500/5 border-2 border-primary-500/30">
                  <p className="text-xs font-semibold text-primary-600 dark:text-primary-300 mb-1">{analysis.proximoPasso.titulo}</p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">{analysis.proximoPasso.descricao}</p>
                </div>
              </Section>

              {/* Footer */}
              <div className="pt-2 pb-1 space-y-2">
                <p className="text-[11px] text-zinc-500 italic text-center">
                  &ldquo;{analysis.resumoEmUmaFrase}&rdquo;
                </p>
                <p className="text-[9px] text-zinc-700 text-center">
                  {t("aiAnalysis.aiDisclaimer")}
                </p>
              </div>
            </>
          )}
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
        <h3 className="text-xs font-semibold text-zinc-600 dark:text-zinc-300 uppercase tracking-wider">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ItemCard({
  titulo,
  descricao,
  borderColor = "border-zinc-700/50",
  titleColor = "text-zinc-700 dark:text-zinc-200",
}: {
  titulo: string;
  descricao: string;
  borderColor?: string;
  titleColor?: string;
}) {
  return (
    <div className={cn("p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-800/60 border", borderColor)}>
      <p className={cn("text-xs font-medium mb-0.5", titleColor)}>{titulo}</p>
      <p className="text-xs text-zinc-400 leading-relaxed">{descricao}</p>
    </div>
  );
}
