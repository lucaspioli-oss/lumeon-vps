"use client";

import { useTranslations } from "next-intl";
import { Volume2, VolumeX } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTimerPrefs } from "@/lib/hooks/use-timer-prefs";
import { usePomodoroSound } from "@/lib/hooks/use-pomodoro-sound";

// Controle compartilhado de avisos sonoros — usado nos painéis do Pomodoro e do
// cronômetro Trabalho/Descanso. Lê e grava as MESMAS preferências (useTimerPrefs),
// então alterar em um lugar reflete no outro.
export function TimerSoundControl() {
  const t = useTranslations("tools");
  const [prefs, setPrefs] = useTimerPrefs();
  const { playBeeps } = usePomodoroSound();

  return (
    <div className="space-y-3">
      {/* Liga/desliga */}
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
          {prefs.soundEnabled ? (
            <Volume2 className="w-4 h-4 text-primary-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-zinc-500" />
          )}
          {t("sound.enabled")}
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.soundEnabled}
          onClick={() => setPrefs({ soundEnabled: !prefs.soundEnabled })}
          className={cn(
            "relative h-6 w-11 rounded-full transition-colors",
            prefs.soundEnabled ? "bg-primary-500" : "bg-zinc-300 dark:bg-zinc-700",
          )}
        >
          <span
            className={cn(
              "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-transform",
              prefs.soundEnabled ? "translate-x-[22px]" : "translate-x-0.5",
            )}
          />
        </button>
      </div>

      {/* Volume + testar */}
      <div
        className={cn(
          "flex items-center gap-3 transition-opacity",
          !prefs.soundEnabled && "opacity-40 pointer-events-none",
        )}
      >
        <span className="text-xs text-zinc-500 w-12">{t("sound.volume")}</span>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={prefs.soundVolume}
          disabled={!prefs.soundEnabled}
          onChange={(e) => setPrefs({ soundVolume: Number(e.target.value) })}
          className="flex-1 h-1.5 accent-primary-500 cursor-pointer"
          aria-label={t("sound.volume")}
        />
        <button
          type="button"
          onClick={() => playBeeps(prefs.soundVolume / 100)}
          disabled={!prefs.soundEnabled}
          className="px-2.5 py-1 text-xs rounded-lg bg-zinc-100 dark:bg-zinc-800/60 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700/60 transition-colors disabled:opacity-40"
        >
          {t("sound.test")}
        </button>
      </div>
    </div>
  );
}
