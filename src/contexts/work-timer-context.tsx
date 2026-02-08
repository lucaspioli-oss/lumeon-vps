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

interface WorkTimerContextValue {
  elapsed: number;
  running: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

const WorkTimerContext = createContext<WorkTimerContextValue | null>(null);

const STORAGE_KEY = "lifequest-work-timer-state";

interface TimerState {
  elapsed: number;
  running: boolean;
  startedAt: number | null;
}

function loadState(): TimerState {
  if (typeof window === "undefined") return { elapsed: 0, running: false, startedAt: null };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { elapsed: 0, running: false, startedAt: null };
}

function saveState(state: TimerState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function syncToServer(state: TimerState) {
  fetch("/api/timer/work", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(state),
  }).catch(() => {});
}

export function WorkTimerProvider({ children }: { children: ReactNode }) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const startedAtRef = useRef<number | null>(null);
  const baseElapsedRef = useRef(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initialized = useRef(false);

  // Restore state: try server first, fallback to localStorage
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const applyState = (saved: TimerState) => {
      if (saved.running && saved.startedAt) {
        const now = Date.now();
        const additionalSeconds = Math.floor((now - saved.startedAt) / 1000);
        const total = saved.elapsed + additionalSeconds;
        baseElapsedRef.current = total;
        startedAtRef.current = now;
        setElapsed(total);
        setRunning(true);
      } else {
        baseElapsedRef.current = saved.elapsed;
        setElapsed(saved.elapsed);
      }
      // Update localStorage cache
      saveState(saved);
    };

    // Try server first
    fetch("/api/timer/work")
      .then((res) => {
        if (!res.ok) throw new Error("not ok");
        return res.json();
      })
      .then((serverState: TimerState) => {
        applyState(serverState);
      })
      .catch(() => {
        // Fallback to localStorage
        applyState(loadState());
      });
  }, []);

  // Tick interval
  useEffect(() => {
    if (running) {
      if (!startedAtRef.current) startedAtRef.current = Date.now();
      intervalRef.current = setInterval(() => {
        const now = Date.now();
        const seconds = Math.floor((now - startedAtRef.current!) / 1000);
        const total = baseElapsedRef.current + seconds;
        setElapsed(total);
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [running]);

  // Persist state to localStorage
  useEffect(() => {
    saveState({
      elapsed: baseElapsedRef.current,
      running,
      startedAt: startedAtRef.current,
    });
  }, [running, elapsed]);

  const start = useCallback(() => {
    startedAtRef.current = Date.now();
    setRunning(true);
    const state: TimerState = {
      elapsed: baseElapsedRef.current,
      running: true,
      startedAt: startedAtRef.current,
    };
    saveState(state);
    syncToServer(state);
  }, []);

  const pause = useCallback(() => {
    if (startedAtRef.current) {
      const seconds = Math.floor((Date.now() - startedAtRef.current) / 1000);
      baseElapsedRef.current += seconds;
    }
    startedAtRef.current = null;
    setRunning(false);
    const state: TimerState = {
      elapsed: baseElapsedRef.current,
      running: false,
      startedAt: null,
    };
    saveState(state);
    syncToServer(state);
  }, []);

  const reset = useCallback(() => {
    baseElapsedRef.current = 0;
    startedAtRef.current = null;
    setElapsed(0);
    setRunning(false);
    const state: TimerState = { elapsed: 0, running: false, startedAt: null };
    saveState(state);
    syncToServer(state);
  }, []);

  // Cleanup interval on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <WorkTimerContext.Provider value={{ elapsed, running, start, pause, reset }}>
      {children}
    </WorkTimerContext.Provider>
  );
}

export function useWorkTimer() {
  const context = useContext(WorkTimerContext);
  if (!context) {
    throw new Error("useWorkTimer must be used within a WorkTimerProvider");
  }
  return context;
}
