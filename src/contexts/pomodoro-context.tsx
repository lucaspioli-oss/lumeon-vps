"use client";

import {
  createContext,
  useContext,
  useState,
  useRef,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import { usePomodoroSound } from "@/lib/hooks/use-pomodoro-sound";
import { getTimerPrefs } from "@/lib/hooks/use-timer-prefs";

type Phase = "work" | "shortBreak" | "longBreak";
type Status = "idle" | "running" | "paused";

interface PomodoroSettings {
  workDuration: number; // minutes
  shortBreakDuration: number;
  longBreakDuration: number;
  cyclesBeforeLongBreak: number;
}

interface PomodoroState {
  phase: Phase;
  status: Status;
  timeRemaining: number; // seconds
  currentCycle: number;
  completedPomodoros: number;
  settings: PomodoroSettings;
}

interface PomodoroContextValue extends PomodoroState {
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  updateSettings: (settings: Partial<PomodoroSettings>) => void;
  phaseDuration: number; // total seconds for current phase
}

const PomodoroContext = createContext<PomodoroContextValue | null>(null);

const DEFAULT_SETTINGS: PomodoroSettings = {
  workDuration: 25,
  shortBreakDuration: 5,
  longBreakDuration: 15,
  cyclesBeforeLongBreak: 4,
};

const STORAGE_KEY = "lumeon-pomodoro-settings";
const POMODOROS_KEY = "lumeon-pomodoro-count";
const POMODOROS_DATE_KEY = "lumeon-pomodoro-date";
const TIMER_STATE_KEY = "lumeon-pomodoro-timer-state";

interface PersistedTimerState {
  phase: Phase;
  status: Status;
  currentCycle: number;
  endTimestamp: number | null; // Date.now() when timer ends (for running)
  pausedRemaining: number | null; // seconds remaining when paused
}

interface ServerPomodoroState {
  phase: string;
  status: string;
  currentCycle: number;
  endTimestamp: number | null;
  pausedRemaining: number | null;
  completedToday: number;
  completedDate: string | null;
  workDuration: number;
  shortBreakDuration: number;
  longBreakDuration: number;
  cyclesBeforeLongBreak: number;
}

function loadSettings(): PomodoroSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
    }
  } catch {}
  return DEFAULT_SETTINGS;
}

function loadTodayPomodoros(): number {
  if (typeof window === "undefined") return 0;
  try {
    const date = localStorage.getItem(POMODOROS_DATE_KEY);
    const today = new Date().toISOString().slice(0, 10);
    if (date === today) {
      return parseInt(localStorage.getItem(POMODOROS_KEY) || "0", 10);
    }
    localStorage.setItem(POMODOROS_DATE_KEY, today);
    localStorage.setItem(POMODOROS_KEY, "0");
  } catch {}
  return 0;
}

function getPhaseSeconds(phase: Phase, settings: PomodoroSettings): number {
  switch (phase) {
    case "work":
      return settings.workDuration * 60;
    case "shortBreak":
      return settings.shortBreakDuration * 60;
    case "longBreak":
      return settings.longBreakDuration * 60;
  }
}

function saveTimerState(state: PersistedTimerState): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(TIMER_STATE_KEY, JSON.stringify(state));
  } catch {}
}

function loadTimerState(): PersistedTimerState | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(TIMER_STATE_KEY);
    if (stored) return JSON.parse(stored);
  } catch {}
  return null;
}

function clearTimerState(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(TIMER_STATE_KEY);
  } catch {}
}

function syncPomodoroToServer(
  timerState: PersistedTimerState,
  settings: PomodoroSettings,
  completedToday: number,
) {
  const today = new Date().toISOString().slice(0, 10);
  fetch("/api/timer/pomodoro", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      phase: timerState.phase,
      status: timerState.status,
      currentCycle: timerState.currentCycle,
      endTimestamp: timerState.endTimestamp,
      pausedRemaining: timerState.pausedRemaining,
      completedToday,
      completedDate: today,
      workDuration: settings.workDuration,
      shortBreakDuration: settings.shortBreakDuration,
      longBreakDuration: settings.longBreakDuration,
      cyclesBeforeLongBreak: settings.cyclesBeforeLongBreak,
    }),
  }).catch(() => {});
}

export function PomodoroProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<PomodoroSettings>(DEFAULT_SETTINGS);
  const [phase, setPhase] = useState<Phase>("work");
  const [status, setStatus] = useState<Status>("idle");
  const [timeRemaining, setTimeRemaining] = useState(() =>
    getPhaseSeconds("work", DEFAULT_SETTINGS)
  );
  const [currentCycle, setCurrentCycle] = useState(1);
  const [completedPomodoros, setCompletedPomodoros] = useState(0);
  const [restored, setRestored] = useState(false);

  const endTimestampRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const { playBeeps } = usePomodoroSound();

  // Toca o aviso sonoro respeitando a preferência do usuário (liga/desliga + volume).
  const playAlert = useCallback(() => {
    const prefs = getTimerPrefs();
    if (prefs.soundEnabled) playBeeps(prefs.soundVolume / 100);
  }, [playBeeps]);

  // Refs for accessing current values in callbacks without stale closures
  const phaseRef = useRef(phase);
  const cycleRef = useRef(currentCycle);
  const settingsRef = useRef(settings);
  const completedRef = useRef(completedPomodoros);

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { cycleRef.current = currentCycle; }, [currentCycle]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => { completedRef.current = completedPomodoros; }, [completedPomodoros]);

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    endTimestampRef.current = null;
  }, []);

  const handlePhaseEnd = useCallback(() => {
    clearTimer();
    playAlert();

    const curPhase = phaseRef.current;
    const curCycle = cycleRef.current;
    const curSettings = settingsRef.current;

    let nextPhase: Phase;
    let nextCycle = curCycle;

    if (curPhase === "work") {
      setCompletedPomodoros((prev) => {
        const newCount = prev + 1;
        try {
          const today = new Date().toISOString().slice(0, 10);
          localStorage.setItem(POMODOROS_KEY, String(newCount));
          localStorage.setItem(POMODOROS_DATE_KEY, today);
        } catch {}
        // Sync to server with updated count
        const timerState: PersistedTimerState = {
          phase: curCycle >= curSettings.cyclesBeforeLongBreak ? "longBreak" : "shortBreak",
          status: "idle",
          currentCycle: curCycle >= curSettings.cyclesBeforeLongBreak ? curCycle : curCycle,
          endTimestamp: null,
          pausedRemaining: null,
        };
        syncPomodoroToServer(timerState, curSettings, newCount);
        return newCount;
      });

      if (curCycle >= curSettings.cyclesBeforeLongBreak) {
        nextPhase = "longBreak";
      } else {
        nextPhase = "shortBreak";
      }
    } else if (curPhase === "shortBreak") {
      nextPhase = "work";
      nextCycle = curCycle + 1;
      setCurrentCycle(nextCycle);
    } else {
      nextPhase = "work";
      nextCycle = 1;
      setCurrentCycle(1);
    }

    const nextDuration = getPhaseSeconds(nextPhase, curSettings);
    setPhase(nextPhase);
    setTimeRemaining(nextDuration);
    setStatus("idle");

    // Persist idle state so a reload doesn't try to resume an ended timer
    saveTimerState({
      phase: nextPhase,
      status: "idle",
      currentCycle: nextCycle,
      endTimestamp: null,
      pausedRemaining: null,
    });

    // Sync to server (for non-work phase ends)
    if (curPhase !== "work") {
      syncPomodoroToServer(
        {
          phase: nextPhase,
          status: "idle",
          currentCycle: nextCycle,
          endTimestamp: null,
          pausedRemaining: null,
        },
        curSettings,
        completedRef.current,
      );
    }
  }, [clearTimer, playAlert]);

  const startTimer = useCallback(
    (seconds: number) => {
      clearTimer();
      const end = Date.now() + seconds * 1000;
      endTimestampRef.current = end;

      intervalRef.current = setInterval(() => {
        const remaining = Math.ceil((end - Date.now()) / 1000);
        if (remaining <= 0) {
          setTimeRemaining(0);
          handlePhaseEnd();
        } else {
          setTimeRemaining(remaining);
        }
      }, 1000);
    },
    [clearTimer, handlePhaseEnd]
  );

  // Persist timer state whenever status/phase/cycle changes
  const persistState = useCallback(
    (s: Status, p: Phase, c: number, endTs: number | null, pausedRem: number | null) => {
      saveTimerState({
        phase: p,
        status: s,
        currentCycle: c,
        endTimestamp: endTs,
        pausedRemaining: pausedRem,
      });
    },
    []
  );

  const start = useCallback(() => {
    const seconds = getPhaseSeconds(phase, settings);
    setTimeRemaining(seconds);
    setStatus("running");
    startTimer(seconds);
    const endTs = Date.now() + seconds * 1000;
    persistState("running", phase, currentCycle, endTs, null);
    syncPomodoroToServer(
      { phase, status: "running", currentCycle, endTimestamp: endTs, pausedRemaining: null },
      settings,
      completedPomodoros,
    );
  }, [phase, settings, startTimer, currentCycle, persistState, completedPomodoros]);

  const pause = useCallback(() => {
    clearTimer();
    setStatus("paused");
    persistState("paused", phaseRef.current, cycleRef.current, null, timeRemaining);
    syncPomodoroToServer(
      { phase: phaseRef.current, status: "paused", currentCycle: cycleRef.current, endTimestamp: null, pausedRemaining: timeRemaining },
      settingsRef.current,
      completedRef.current,
    );
  }, [clearTimer, timeRemaining, persistState]);

  const resume = useCallback(() => {
    setStatus("running");
    startTimer(timeRemaining);
    const endTs = Date.now() + timeRemaining * 1000;
    persistState("running", phaseRef.current, cycleRef.current, endTs, null);
    syncPomodoroToServer(
      { phase: phaseRef.current, status: "running", currentCycle: cycleRef.current, endTimestamp: endTs, pausedRemaining: null },
      settingsRef.current,
      completedRef.current,
    );
  }, [timeRemaining, startTimer, persistState]);

  const reset = useCallback(() => {
    clearTimer();
    setPhase("work");
    setStatus("idle");
    setCurrentCycle(1);
    setTimeRemaining(getPhaseSeconds("work", settings));
    clearTimerState();
    syncPomodoroToServer(
      { phase: "work", status: "idle", currentCycle: 1, endTimestamp: null, pausedRemaining: null },
      settings,
      completedPomodoros,
    );
  }, [clearTimer, settings, completedPomodoros]);

  const skip = useCallback(() => {
    handlePhaseEnd();
  }, [handlePhaseEnd]);

  const updateSettings = useCallback(
    (partial: Partial<PomodoroSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...partial };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {}

        if (status === "idle") {
          setTimeRemaining(getPhaseSeconds(phase, next));
        }

        // Sync settings to server
        syncPomodoroToServer(
          { phase: phaseRef.current, status, currentCycle: cycleRef.current, endTimestamp: endTimestampRef.current, pausedRemaining: status === "paused" ? timeRemaining : null },
          next,
          completedRef.current,
        );

        return next;
      });
    },
    [status, phase, timeRemaining]
  );

  // Load settings, pomodoro count, and restore timer state on mount
  useEffect(() => {
    // Try loading from server first
    fetch("/api/timer/pomodoro")
      .then((res) => {
        if (!res.ok) throw new Error("not ok");
        return res.json();
      })
      .then((server: ServerPomodoroState) => {
        const serverSettings: PomodoroSettings = {
          workDuration: server.workDuration,
          shortBreakDuration: server.shortBreakDuration,
          longBreakDuration: server.longBreakDuration,
          cyclesBeforeLongBreak: server.cyclesBeforeLongBreak,
        };
        setSettings(serverSettings);
        settingsRef.current = serverSettings;

        // Save settings to localStorage cache
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(serverSettings));
        } catch {}

        // Handle completed pomodoros
        const today = new Date().toISOString().slice(0, 10);
        const pomCount = server.completedDate === today ? server.completedToday : 0;
        setCompletedPomodoros(pomCount);
        completedRef.current = pomCount;
        try {
          localStorage.setItem(POMODOROS_KEY, String(pomCount));
          localStorage.setItem(POMODOROS_DATE_KEY, today);
        } catch {}

        const serverPhase = server.phase as Phase;
        const serverStatus = server.status as Status;

        if (serverStatus !== "idle") {
          setPhase(serverPhase);
          setCurrentCycle(server.currentCycle);
          phaseRef.current = serverPhase;
          cycleRef.current = server.currentCycle;

          if (serverStatus === "running" && server.endTimestamp) {
            const remaining = Math.ceil((server.endTimestamp - Date.now()) / 1000);
            if (remaining > 0) {
              setTimeRemaining(remaining);
              setStatus("running");
              const end = server.endTimestamp;
              endTimestampRef.current = end;
              intervalRef.current = setInterval(() => {
                const rem = Math.ceil((end - Date.now()) / 1000);
                if (rem <= 0) {
                  setTimeRemaining(0);
                  clearInterval(intervalRef.current!);
                  intervalRef.current = null;
                  endTimestampRef.current = null;
                  playAlert();
                  const curPhase = serverPhase;
                  const curCycle = server.currentCycle;
                  let nextPhase: Phase;
                  let nextCycle = curCycle;

                  if (curPhase === "work") {
                    setCompletedPomodoros((prev) => {
                      const newCount = prev + 1;
                      try {
                        const td = new Date().toISOString().slice(0, 10);
                        localStorage.setItem(POMODOROS_KEY, String(newCount));
                        localStorage.setItem(POMODOROS_DATE_KEY, td);
                      } catch {}
                      return newCount;
                    });
                    nextPhase = curCycle >= serverSettings.cyclesBeforeLongBreak ? "longBreak" : "shortBreak";
                  } else if (curPhase === "shortBreak") {
                    nextPhase = "work";
                    nextCycle = curCycle + 1;
                    setCurrentCycle(nextCycle);
                  } else {
                    nextPhase = "work";
                    nextCycle = 1;
                    setCurrentCycle(1);
                  }

                  setPhase(nextPhase);
                  setTimeRemaining(getPhaseSeconds(nextPhase, serverSettings));
                  setStatus("idle");
                  saveTimerState({
                    phase: nextPhase,
                    status: "idle",
                    currentCycle: nextCycle,
                    endTimestamp: null,
                    pausedRemaining: null,
                  });
                } else {
                  setTimeRemaining(rem);
                }
              }, 1000);
            } else {
              // Timer expired while away
              let nextPhase: Phase;
              let nextCycle = server.currentCycle;

              if (serverPhase === "work") {
                setCompletedPomodoros((prev) => {
                  const newCount = prev + 1;
                  try {
                    const td = new Date().toISOString().slice(0, 10);
                    localStorage.setItem(POMODOROS_KEY, String(newCount));
                    localStorage.setItem(POMODOROS_DATE_KEY, td);
                  } catch {}
                  return newCount;
                });
                nextPhase = server.currentCycle >= serverSettings.cyclesBeforeLongBreak
                  ? "longBreak"
                  : "shortBreak";
              } else if (serverPhase === "shortBreak") {
                nextPhase = "work";
                nextCycle = server.currentCycle + 1;
                setCurrentCycle(nextCycle);
              } else {
                nextPhase = "work";
                nextCycle = 1;
                setCurrentCycle(1);
              }

              setPhase(nextPhase);
              setTimeRemaining(getPhaseSeconds(nextPhase, serverSettings));
              setStatus("idle");
              saveTimerState({
                phase: nextPhase,
                status: "idle",
                currentCycle: nextCycle,
                endTimestamp: null,
                pausedRemaining: null,
              });
              playAlert();
            }
          } else if (serverStatus === "paused" && server.pausedRemaining != null) {
            setTimeRemaining(server.pausedRemaining);
            setStatus("paused");
          } else {
            setTimeRemaining(getPhaseSeconds(serverPhase, serverSettings));
            setStatus("idle");
          }
        } else {
          setTimeRemaining(getPhaseSeconds("work", serverSettings));
        }

        setRestored(true);
      })
      .catch(() => {
        // Fallback to localStorage (same as original logic)
        const loaded = loadSettings();
        setSettings(loaded);
        settingsRef.current = loaded;
        setCompletedPomodoros(loadTodayPomodoros());

        const savedState = loadTimerState();

        if (savedState && savedState.status !== "idle") {
          setPhase(savedState.phase);
          setCurrentCycle(savedState.currentCycle);
          phaseRef.current = savedState.phase;
          cycleRef.current = savedState.currentCycle;

          if (savedState.status === "running" && savedState.endTimestamp) {
            const remaining = Math.ceil((savedState.endTimestamp - Date.now()) / 1000);
            if (remaining > 0) {
              setTimeRemaining(remaining);
              setStatus("running");
              const end = savedState.endTimestamp;
              endTimestampRef.current = end;
              intervalRef.current = setInterval(() => {
                const rem = Math.ceil((end - Date.now()) / 1000);
                if (rem <= 0) {
                  setTimeRemaining(0);
                  clearInterval(intervalRef.current!);
                  intervalRef.current = null;
                  endTimestampRef.current = null;
                  playAlert();
                  const curPhase = savedState.phase;
                  const curCycle = savedState.currentCycle;
                  let nextPhase: Phase;
                  let nextCycle = curCycle;

                  if (curPhase === "work") {
                    setCompletedPomodoros((prev) => {
                      const newCount = prev + 1;
                      try {
                        const today = new Date().toISOString().slice(0, 10);
                        localStorage.setItem(POMODOROS_KEY, String(newCount));
                        localStorage.setItem(POMODOROS_DATE_KEY, today);
                      } catch {}
                      return newCount;
                    });
                    nextPhase = curCycle >= loaded.cyclesBeforeLongBreak ? "longBreak" : "shortBreak";
                  } else if (curPhase === "shortBreak") {
                    nextPhase = "work";
                    nextCycle = curCycle + 1;
                    setCurrentCycle(nextCycle);
                  } else {
                    nextPhase = "work";
                    nextCycle = 1;
                    setCurrentCycle(1);
                  }

                  setPhase(nextPhase);
                  setTimeRemaining(getPhaseSeconds(nextPhase, loaded));
                  setStatus("idle");
                  saveTimerState({
                    phase: nextPhase,
                    status: "idle",
                    currentCycle: nextCycle,
                    endTimestamp: null,
                    pausedRemaining: null,
                  });
                } else {
                  setTimeRemaining(rem);
                }
              }, 1000);
            } else {
              let nextPhase: Phase;
              let nextCycle = savedState.currentCycle;

              if (savedState.phase === "work") {
                setCompletedPomodoros((prev) => {
                  const newCount = prev + 1;
                  try {
                    const today = new Date().toISOString().slice(0, 10);
                    localStorage.setItem(POMODOROS_KEY, String(newCount));
                    localStorage.setItem(POMODOROS_DATE_KEY, today);
                  } catch {}
                  return newCount;
                });
                nextPhase = savedState.currentCycle >= loaded.cyclesBeforeLongBreak
                  ? "longBreak"
                  : "shortBreak";
              } else if (savedState.phase === "shortBreak") {
                nextPhase = "work";
                nextCycle = savedState.currentCycle + 1;
                setCurrentCycle(nextCycle);
              } else {
                nextPhase = "work";
                nextCycle = 1;
                setCurrentCycle(1);
              }

              setPhase(nextPhase);
              setTimeRemaining(getPhaseSeconds(nextPhase, loaded));
              setStatus("idle");
              saveTimerState({
                phase: nextPhase,
                status: "idle",
                currentCycle: nextCycle,
                endTimestamp: null,
                pausedRemaining: null,
              });
              playAlert();
            }
          } else if (savedState.status === "paused" && savedState.pausedRemaining != null) {
            setTimeRemaining(savedState.pausedRemaining);
            setStatus("paused");
          } else {
            setTimeRemaining(getPhaseSeconds(savedState.phase, loaded));
            setStatus("idle");
          }
        } else {
          setTimeRemaining(getPhaseSeconds("work", loaded));
        }

        setRestored(true);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save state before unload (covers tab close / navigation)
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (status === "running" && endTimestampRef.current) {
        saveTimerState({
          phase: phaseRef.current,
          status: "running",
          currentCycle: cycleRef.current,
          endTimestamp: endTimestampRef.current,
          pausedRemaining: null,
        });
      } else if (status === "paused") {
        saveTimerState({
          phase: phaseRef.current,
          status: "paused",
          currentCycle: cycleRef.current,
          endTimestamp: null,
          pausedRemaining: timeRemaining,
        });
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [status, timeRemaining]);

  useEffect(() => {
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, []);

  const phaseDuration = getPhaseSeconds(phase, settings);

  return (
    <PomodoroContext.Provider
      value={{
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
      }}
    >
      {children}
    </PomodoroContext.Provider>
  );
}

export function usePomodoro() {
  const context = useContext(PomodoroContext);
  if (!context) {
    throw new Error("usePomodoro must be used within a PomodoroProvider");
  }
  return context;
}
