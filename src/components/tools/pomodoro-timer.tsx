"use client";

import { useState, useRef, useEffect } from "react";
import { useTranslations } from "next-intl";
import { usePomodoro } from "@/contexts/pomodoro-context";
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  ChevronDown,
  ChevronUp,
  Timer,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { TimerSoundControl } from "@/components/tools/timer-sound-control";

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function getPhaseConfig() {
  const s = typeof window !== "undefined" ? getComputedStyle(document.documentElement) : null;
  const primary = s?.getPropertyValue("--primary-500").trim() || "139 92 246";
  const primaryRgb = primary.replace(/ /g, ", ");
  return {
    work: { color: "text-primary-400", bg: "bg-primary-500/15", border: "border-primary-500/30", ring: `rgb(${primaryRgb})`, glow: `rgba(${primaryRgb}, 0.3)` },
    shortBreak: { color: "text-emerald-400", bg: "bg-emerald-500/15", border: "border-emerald-500/30", ring: "#10B981", glow: "rgba(16, 185, 129, 0.3)" },
    longBreak: { color: "text-blue-400", bg: "bg-blue-500/15", border: "border-blue-500/30", ring: "#3B82F6", glow: "rgba(59, 130, 246, 0.3)" },
  };
}

export function PomodoroTimer() {
  const {
    phase,
    status,
    timeRemaining,
    currentCycle,
    completedPomodoros,
    settings,
    phaseDuration,
    start,
    pause,
    resume,
    reset,
    skip,
    updateSettings,
  } = usePomodoro();

  const t = useTranslations("tools");
  const [showSettings, setShowSettings] = useState(false);
  const config = getPhaseConfig()[phase];

  // SVG ring progress
  const radius = 120;
  const circumference = 2 * Math.PI * radius;
  const progress = phaseDuration > 0 ? timeRemaining / phaseDuration : 1;
  const strokeDashoffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center gap-6">
      {/* Phase badge */}
      <div
        className={cn(
          "px-4 py-1.5 rounded-full text-xs font-bold tracking-widest border",
          config.bg,
          config.border,
          config.color
        )}
      >
        {t(`pomodoro.phase.${phase}`)}
      </div>

      {/* Timer ring */}
      <div className="relative w-[280px] h-[280px] flex items-center justify-center">
        <svg
          className="absolute inset-0 -rotate-90"
          width="280"
          height="280"
          viewBox="0 0 280 280"
        >
          {/* Background ring */}
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke="#27272a"
            strokeWidth="6"
          />
          {/* Progress ring */}
          <circle
            cx="140"
            cy="140"
            r={radius}
            fill="none"
            stroke={config.ring}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            style={{
              transition: "stroke-dashoffset 1s linear",
              filter: status === "running" ? `drop-shadow(0 0 8px ${config.glow})` : "none",
            }}
          />
        </svg>

        {/* Center content */}
        <div className="flex flex-col items-center gap-2 z-10">
          <span className="text-5xl font-mono tabular-nums text-zinc-800 dark:text-zinc-100 tracking-tight">
            {formatTime(timeRemaining)}
          </span>

          {/* Cycle dots */}
          <div className="flex gap-2 mt-1">
            {Array.from({ length: settings.cyclesBeforeLongBreak }).map((_, i) => {
              const completed = i < currentCycle - 1;
              const isCurrent = i === currentCycle - 1 && phase === "work";
              return (
                <div
                  key={i}
                  className={cn(
                    "w-2.5 h-2.5 rounded-full transition-colors",
                    completed
                      ? "bg-red-400"
                      : isCurrent
                        ? "bg-red-400/50"
                        : "bg-zinc-700"
                  )}
                />
              );
            })}
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-4">
        <button
          onClick={reset}
          className="p-3 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title={t("pomodoro.reset")}
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        {status === "idle" ? (
          <button
            onClick={start}
            className="p-4 rounded-2xl bg-primary-500 hover:bg-primary-600 text-white transition-colors glow-sm"
          >
            <Play className="w-7 h-7 ml-0.5" />
          </button>
        ) : status === "running" ? (
          <button
            onClick={pause}
            className="p-4 rounded-2xl bg-primary-500 hover:bg-primary-600 text-white transition-colors glow-sm"
          >
            <Pause className="w-7 h-7" />
          </button>
        ) : (
          <button
            onClick={resume}
            className="p-4 rounded-2xl bg-primary-500 hover:bg-primary-600 text-white transition-colors glow-sm"
          >
            <Play className="w-7 h-7 ml-0.5" />
          </button>
        )}

        <button
          onClick={skip}
          className="p-3 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title={t("pomodoro.skip")}
        >
          <SkipForward className="w-5 h-5" />
        </button>
      </div>

      {/* Completed count */}
      <div className="flex items-center gap-2 text-zinc-400 text-sm">
        <Timer className="w-4 h-4" />
        <span>
          {t("pomodoro.completedToday", { count: completedPomodoros })}
        </span>
      </div>

      {/* Settings toggle */}
      <button
        onClick={() => setShowSettings(!showSettings)}
        className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
      >
        {showSettings ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {t("pomodoro.settings")}
      </button>

      {/* Settings panel */}
      {showSettings && (
        <div className="w-full max-w-xs space-y-5 p-4 rounded-2xl bg-white/80 dark:bg-surface-card/80 border border-zinc-200 dark:border-zinc-800">
          <SettingRow
            label={t("pomodoro.setting.work")}
            value={settings.workDuration}
            onChange={(v) => updateSettings({ workDuration: v })}
            min={1}
            suffix={t("pomodoro.minutes")}
            disabled={status !== "idle"}
            presets={[25, 45, 60, 90]}
          />
          <SettingRow
            label={t("pomodoro.setting.shortBreak")}
            value={settings.shortBreakDuration}
            onChange={(v) => updateSettings({ shortBreakDuration: v })}
            min={1}
            suffix={t("pomodoro.minutes")}
            disabled={status !== "idle"}
            presets={[5, 10, 15]}
          />
          <SettingRow
            label={t("pomodoro.setting.longBreak")}
            value={settings.longBreakDuration}
            onChange={(v) => updateSettings({ longBreakDuration: v })}
            min={1}
            suffix={t("pomodoro.minutes")}
            disabled={status !== "idle"}
            presets={[15, 20, 30]}
          />
          <SettingRow
            label={t("pomodoro.setting.cycles")}
            value={settings.cyclesBeforeLongBreak}
            onChange={(v) => updateSettings({ cyclesBeforeLongBreak: v })}
            min={2}
            suffix=""
            disabled={status !== "idle"}
            presets={[3, 4, 6, 8]}
          />

          {/* Avisos sonoros (preferência compartilhada com o cronômetro) */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
            <TimerSoundControl />
          </div>
        </div>
      )}
    </div>
  );
}

function SettingRow({
  label,
  value,
  onChange,
  min,
  suffix,
  disabled,
  presets,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  suffix: string;
  disabled: boolean;
  presets?: number[];
}) {
  const [draft, setDraft] = useState(String(value));
  const inputRef = useRef<HTMLInputElement>(null);

  // Sync draft when value changes externally (presets, etc.)
  useEffect(() => {
    if (document.activeElement !== inputRef.current) {
      setDraft(String(value));
    }
  }, [value]);

  const commitValue = () => {
    const parsed = parseInt(draft, 10);
    if (!isNaN(parsed) && parsed >= min) {
      onChange(parsed);
      setDraft(String(parsed));
    } else {
      setDraft(String(value));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-zinc-700 dark:text-zinc-300">{label}</span>
        <div className="flex items-center gap-1.5">
          <input
            ref={inputRef}
            type="number"
            value={draft}
            min={min}
            disabled={disabled}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitValue}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                commitValue();
                inputRef.current?.blur();
              }
            }}
            onFocus={(e) => e.target.select()}
            className="w-16 h-8 text-sm text-zinc-800 dark:text-zinc-100 font-mono text-center tabular-nums bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded-lg outline-none focus:border-primary-500/60 disabled:opacity-40 disabled:cursor-not-allowed transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          {suffix && <span className="text-xs text-zinc-500">{suffix}</span>}
        </div>
      </div>
      {presets && presets.length > 0 && (
        <div className="flex gap-1.5 justify-end">
          {presets.map((p) => (
            <button
              key={p}
              onClick={() => onChange(p)}
              disabled={disabled}
              className={cn(
                "px-2.5 py-0.5 text-xs rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed",
                value === p
                  ? "bg-primary-500/20 text-primary-400 border border-primary-500/40"
                  : "bg-zinc-100 dark:bg-zinc-800/60 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700/60 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              {p}{suffix ? ` ${suffix}` : ""}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
