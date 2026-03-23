"use client";

import { useState, useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type OverlayType = "generate" | "adjust" | "swap";

interface GeneratingOverlayProps {
  active: boolean;
  type?: OverlayType;
}

const MESSAGES: Record<OverlayType, string[]> = {
  generate: [
    "Analisando seu perfil...",
    "Calculando macros ideais...",
    "Selecionando alimentos nutritivos...",
    "Equilibrando proteínas e carboidratos...",
    "Montando combinações saborosas...",
    "Organizando as refeições do dia...",
    "Ajustando porções ao seu objetivo...",
    "Verificando variedade nutricional...",
    "Adicionando os toques finais...",
    "Quase pronto! Finalizando plano...",
  ],
  adjust: [
    "Lendo suas preferências...",
    "Recalculando opções...",
    "Substituindo ingredientes...",
    "Rebalanceando macros...",
    "Verificando equilíbrio nutricional...",
    "Finalizando ajustes...",
  ],
  swap: [
    "Buscando alternativas...",
    "Comparando valores nutricionais...",
    "Selecionando melhor opção...",
    "Ajustando porções...",
  ],
};

const INTERVAL_MS = 2800;
const PROGRESS_TICK_MS = 150;
const SLOW_THRESHOLD_S = 30; // Show "taking longer" message after 30s

export function GeneratingOverlay({ active, type = "generate" }: GeneratingOverlayProps) {
  const [msgIndex, setMsgIndex] = useState(0);
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [elapsedS, setElapsedS] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const progressRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const messages = MESSAGES[type];
  const isSlow = elapsedS >= SLOW_THRESHOLD_S;

  // Reset when activated
  useEffect(() => {
    if (active) {
      setMsgIndex(0);
      setProgress(0);
      setFading(false);
      setElapsedS(0);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
      if (progressRef.current) clearInterval(progressRef.current);
      if (timerRef.current) clearInterval(timerRef.current);
    }
  }, [active]);

  // Elapsed time counter
  useEffect(() => {
    if (!active) return;
    timerRef.current = setInterval(() => {
      setElapsedS((prev) => prev + 1);
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [active]);

  // Message rotation
  useEffect(() => {
    if (!active) return;

    intervalRef.current = setInterval(() => {
      setFading(true);
      setTimeout(() => {
        setMsgIndex((prev) => (prev + 1) % messages.length);
        setFading(false);
      }, 300);
    }, INTERVAL_MS);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [active, messages.length]);

  // Progress bar — eases and slows as it approaches max (99%)
  useEffect(() => {
    if (!active) return;

    progressRef.current = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 99) return prev;
        // Phase 1: 0-85 — normal speed
        if (prev < 85) {
          const remaining = 85 - prev;
          const step = Math.max(0.2, remaining * 0.02);
          return Math.min(85, prev + step);
        }
        // Phase 2: 85-95 — slower
        if (prev < 95) {
          const remaining = 95 - prev;
          const step = Math.max(0.05, remaining * 0.008);
          return Math.min(95, prev + step);
        }
        // Phase 3: 95-99 — very slow (keeps moving so it doesn't look stuck)
        const remaining = 99 - prev;
        const step = Math.max(0.01, remaining * 0.003);
        return Math.min(99, prev + step);
      });
    }, PROGRESS_TICK_MS);

    return () => {
      if (progressRef.current) clearInterval(progressRef.current);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div className="flex flex-col items-center justify-center py-10 px-4 gap-6">
      {/* Pulsing icon */}
      <div className="relative">
        <div className="w-16 h-16 rounded-2xl bg-primary-500/15 flex items-center justify-center">
          <div className="w-10 h-10 rounded-xl bg-primary-500/25 flex items-center justify-center animate-pulse">
            <svg
              className="w-5 h-5 text-primary-400"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
            </svg>
          </div>
        </div>
        {/* Orbiting dot */}
        <div className="absolute inset-0 animate-spin" style={{ animationDuration: "3s" }}>
          <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-primary-400 shadow-[0_0_8px_rgba(139,92,246,0.6)]" />
        </div>
      </div>

      {/* Message with fade transition */}
      <div className="text-center min-h-[3rem] flex flex-col items-center justify-center">
        <p
          className={cn(
            "text-sm font-medium text-zinc-700 dark:text-zinc-200 transition-all duration-300",
            fading ? "opacity-0 translate-y-1" : "opacity-100 translate-y-0"
          )}
        >
          {messages[msgIndex]}
        </p>
        {isSlow && (
          <p className="text-[11px] text-zinc-500 mt-1.5 animate-in fade-in duration-500">
            Isso pode levar até 1 minuto para planos completos
          </p>
        )}
      </div>

      {/* Progress bar */}
      <div className="w-full max-w-xs space-y-2">
        <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary-500 via-primary-400 to-neon-blue transition-all duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-[11px] text-zinc-500 text-center tabular-nums">
          {Math.round(progress)}%
        </p>
      </div>
    </div>
  );
}
