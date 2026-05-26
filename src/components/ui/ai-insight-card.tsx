"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Sparkles, ChevronRight, RefreshCw } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { cn } from "@/lib/utils";

interface AiInsightCardProps {
  title: string;
  apiEndpoint: string; // e.g. "/api/meals/ai-analysis"
  onViewDetails: (analysis: unknown) => void;
  accentColor?: string; // tailwind color class prefix, e.g. "primary" | "green" | "cyan"
  icon?: React.ReactNode;
}

interface CacheStatus {
  available: boolean;
  hasCache: boolean;
  remaining: number;
  limit: number;
}

export function AiInsightCard({
  title,
  apiEndpoint,
  onViewDetails,
  accentColor = "primary",
  icon,
}: AiInsightCardProps) {
  const t = useTranslations("ui");
  const [status, setStatus] = useState<CacheStatus | null>(null);
  const [analysis, setAnalysis] = useState<{ data: unknown; summary: string; cached: boolean } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Check status on mount
  useEffect(() => {
    checkStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiEndpoint]);

  const checkStatus = async () => {
    try {
      const res = await fetch(apiEndpoint);
      if (res.ok) {
        const data = await res.json();
        setStatus(data);
        // If there's a cache, auto-load it
        if (data.hasCache) {
          loadCached();
        }
      }
    } catch { /* ignore */ }
  };

  const loadCached = async () => {
    try {
      const res = await fetch(apiEndpoint, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setAnalysis({
          data: data.analysis,
          summary: data.analysis?.resumoEmUmaFrase || "",
          cached: data.cached || false,
        });
      }
    } catch { /* ignore */ }
  };

  const generate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(apiEndpoint, { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        if (data.error === "insufficient_data") {
          setError(data.message || t("aiInsight.insufficientData"));
        } else if (data.error === "rate_limited") {
          setError(data.message || t("aiInsight.rateLimited"));
        } else {
          setError(t("aiInsight.generateError"));
        }
        return;
      }

      setAnalysis({
        data: data.analysis,
        summary: data.analysis?.resumoEmUmaFrase || "",
        cached: data.cached || false,
      });
      // Refresh status
      checkStatus();
    } catch {
      setError(t("aiInsight.connectionError"));
    } finally {
      setLoading(false);
    }
  };

  const accentMap: Record<string, { bg: string; border: string; text: string; glow: string }> = {
    primary: { bg: "bg-primary-500/10", border: "border-primary-500/20", text: "text-primary-400", glow: "hover:bg-primary-500/15" },
    green: { bg: "bg-green-500/10", border: "border-green-500/20", text: "text-green-400", glow: "hover:bg-green-500/15" },
    cyan: { bg: "bg-cyan-500/10", border: "border-cyan-500/20", text: "text-cyan-400", glow: "hover:bg-cyan-500/15" },
  };
  const accent = accentMap[accentColor] || accentMap.primary;

  // Has cached analysis — show summary card
  if (analysis) {
    return (
      <div className={cn("rounded-2xl border p-4", accent.bg, accent.border)}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            {icon || <Sparkles className={cn("w-4 h-4", accent.text)} />}
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{title}</h3>
          </div>
          <button
            onClick={generate}
            disabled={loading}
            className={cn("p-1.5 rounded-lg transition-colors", accent.glow)}
            title={t("aiInsight.refresh")}
          >
            <RefreshCw className={cn("w-3.5 h-3.5", accent.text, loading && "animate-spin")} />
          </button>
        </div>

        <p className="text-xs text-zinc-400 leading-relaxed mb-3 line-clamp-2">
          &ldquo;{analysis.summary}&rdquo;
        </p>

        <button
          onClick={() => onViewDetails(analysis.data)}
          className={cn(
            "w-full flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-medium transition-colors",
            accent.bg, accent.text, accent.glow
          )}
        >
          {t("aiInsight.viewFull")}
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    );
  }

  // No analysis yet — show CTA
  return (
    <div className={cn("rounded-2xl border p-4", accent.bg, accent.border)}>
      <div className="flex items-center gap-2 mb-2">
        {icon || <Sparkles className={cn("w-4 h-4", accent.text)} />}
        <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{title}</h3>
      </div>

      {error && (
        <p className="text-xs text-red-400 mb-2">{error}</p>
      )}

      {!error && (
        <p className="text-xs text-zinc-500 mb-3">
          {t("aiInsight.subtitle")}
          {status && t("aiInsight.remaining", { remaining: status.remaining, limit: status.limit })}
        </p>
      )}

      <button
        onClick={generate}
        disabled={loading}
        className={cn(
          "w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-medium transition-all",
          loading
            ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 cursor-wait"
            : cn("bg-primary-500/20 text-primary-300 hover:bg-primary-500/30 active:scale-[0.98]")
        )}
      >
        {loading ? (
          <>
            <DotSpinner size="sm" />
            {t("aiInsight.analyzing")}
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4" />
            {t("aiInsight.generate")}
          </>
        )}
      </button>
    </div>
  );
}
