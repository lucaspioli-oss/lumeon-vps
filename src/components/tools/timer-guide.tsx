"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Lightbulb, ChevronDown, ChevronUp, Timer, Zap, Brain, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

const OPEN_KEY = "lumeon-tools-guide-open";

// Guia rápido de como usar o cronômetro Trabalho/Descanso (e o Pomodoro) para
// render o dia. Recolhível; lembra a preferência de aberto/fechado.
export function TimerGuide() {
  // Aberto por padrão na primeira visita (descoberta), depois respeita a escolha.
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const t = useTranslations("tools");

  useEffect(() => {
    try {
      const saved = localStorage.getItem(OPEN_KEY);
      setOpen(saved === null ? true : saved === "1");
    } catch {
      setOpen(true);
    }
    setHydrated(true);
  }, []);

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(OPEN_KEY, next ? "1" : "0");
      } catch {}
      return next;
    });
  };

  const rhythms = [
    { icon: Timer, key: "rhythm1", accent: "text-primary-400 bg-primary-500/10 border-primary-500/20" },
    { icon: Zap, key: "rhythm2", accent: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
    { icon: Brain, key: "rhythm3", accent: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  ] as const;

  const steps = ["step1", "step2", "step3", "step4"] as const;

  return (
    <div className="rounded-2xl bg-white/60 dark:bg-surface-card/60 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      {/* Header */}
      <button
        onClick={toggle}
        className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
      >
        <span className="flex items-center gap-2.5">
          <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-primary-500/15 text-primary-400">
            <Lightbulb className="w-4 h-4" />
          </span>
          <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            {t("guide.toggle")}
          </span>
        </span>
        {hydrated && (open ? (
          <ChevronUp className="w-4 h-4 text-zinc-500 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-500 shrink-0" />
        ))}
      </button>

      {/* Body */}
      {hydrated && open && (
        <div className="px-5 pb-5 space-y-5">
          {/* Intro */}
          <div>
            <h3 className="text-base font-semibold text-zinc-800 dark:text-zinc-100">
              {t("guide.title")}
            </h3>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
              {t("guide.intro")}
            </p>
          </div>

          {/* Rhythms */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {t("guide.rhythmsTitle")}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {rhythms.map(({ icon: Icon, key, accent }) => (
                <div
                  key={key}
                  className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white/40 dark:bg-zinc-900/30 p-3"
                >
                  <span className={cn("inline-flex items-center justify-center w-7 h-7 rounded-lg border mb-2", accent)}>
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                    {t(`guide.${key}Title`)}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    {t(`guide.${key}Desc`)}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Steps */}
          <div className="space-y-2.5">
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {t("guide.stepsTitle")}
            </p>
            <ol className="space-y-2">
              {steps.map((key, i) => (
                <li key={key} className="flex items-start gap-2.5">
                  <span className="flex items-center justify-center w-5 h-5 shrink-0 rounded-full bg-primary-500/15 text-primary-400 text-[11px] font-bold mt-0.5">
                    {i + 1}
                  </span>
                  <span className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {t(`guide.${key}`)}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          {/* Tip */}
          <div className="flex items-start gap-2.5 rounded-xl bg-primary-500/[0.07] border border-primary-500/20 p-3.5">
            <Sparkles className="w-4 h-4 text-primary-400 shrink-0 mt-0.5" />
            <p className="text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
              <span className="font-semibold text-primary-400">{t("guide.tipTitle")}: </span>
              {t("guide.tip")}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
