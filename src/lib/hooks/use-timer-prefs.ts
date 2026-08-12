"use client";

import { useSyncExternalStore, useCallback } from "react";

// Preferências compartilhadas dos cronômetros (Pomodoro + Trabalho/Descanso):
// avisos sonoros (liga/desliga + volume) e metas diárias de trabalho/descanso.
//
// Vivem em um store externo (módulo) para que TANTO os componentes React QUANTO
// os contextos (pomodoro-context, work-timer) possam ler de forma síncrona — o
// contexto precisa saber, na hora em que uma fase termina, se deve tocar o som.
// Persistência: cache instantâneo em localStorage + sync com o servidor via
// /api/settings (cross-device). Degrada de forma silenciosa quando offline.

export interface TimerPrefs {
  soundEnabled: boolean;
  soundVolume: number; // 0..100
  dailyWorkGoalMin: number; // 0 = sem meta
  dailyRestGoalMin: number; // 0 = sem meta
}

const DEFAULTS: TimerPrefs = {
  soundEnabled: true,
  soundVolume: 50,
  dailyWorkGoalMin: 0,
  dailyRestGoalMin: 0,
};

const LS_KEY = "lumeon-timer-prefs";

let state: TimerPrefs = { ...DEFAULTS };
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

function loadLocal(): TimerPrefs {
  if (typeof window === "undefined") return { ...DEFAULTS };
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULTS };
}

function saveLocal(s: TimerPrefs) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(s));
  } catch {}
}

// Hidratação síncrona do cache local no client (antes de qualquer render).
if (typeof window !== "undefined") {
  state = loadLocal();
}

// ── Hidratação a partir do servidor (uma vez por sessão de página) ──
let serverFetched = false;
function hydrateFromServer() {
  if (serverFetched || typeof window === "undefined") return;
  serverFetched = true;
  fetch("/api/settings")
    .then((r) => (r.ok ? r.json() : null))
    .then((s) => {
      if (!s) return;
      const next: TimerPrefs = {
        soundEnabled:
          typeof s.timerSoundEnabled === "boolean" ? s.timerSoundEnabled : state.soundEnabled,
        soundVolume:
          typeof s.timerSoundVolume === "number" ? s.timerSoundVolume : state.soundVolume,
        dailyWorkGoalMin:
          typeof s.dailyWorkGoalMin === "number" ? s.dailyWorkGoalMin : state.dailyWorkGoalMin,
        dailyRestGoalMin:
          typeof s.dailyRestGoalMin === "number" ? s.dailyRestGoalMin : state.dailyRestGoalMin,
      };
      state = next;
      saveLocal(next);
      emit();
    })
    .catch(() => {});
}

// ── Sync com o servidor (debounced — evita um PUT por tecla no slider) ──
let putTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleServerSync() {
  if (typeof window === "undefined") return;
  if (putTimer) clearTimeout(putTimer);
  putTimer = setTimeout(() => {
    fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timerSoundEnabled: state.soundEnabled,
        timerSoundVolume: state.soundVolume,
        dailyWorkGoalMin: state.dailyWorkGoalMin,
        dailyRestGoalMin: state.dailyRestGoalMin,
      }),
    }).catch(() => {});
  }, 600);
}

/** Leitura síncrona — usada pelos contextos na hora de decidir tocar o som. */
export function getTimerPrefs(): TimerPrefs {
  return state;
}

export function setTimerPrefs(partial: Partial<TimerPrefs>) {
  state = { ...state, ...partial };
  saveLocal(state);
  emit();
  scheduleServerSync();
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  hydrateFromServer();
  return () => {
    listeners.delete(cb);
  };
}

/** Hook React reativo. Retorna [prefs, setPrefs]. */
export function useTimerPrefs(): [TimerPrefs, (p: Partial<TimerPrefs>) => void] {
  const prefs = useSyncExternalStore(
    subscribe,
    () => state,
    () => DEFAULTS,
  );
  const set = useCallback((p: Partial<TimerPrefs>) => setTimerPrefs(p), []);
  return [prefs, set];
}
