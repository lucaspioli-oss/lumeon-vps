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

export type TimerMode = "idle" | "work" | "rest";

interface WorkTimerContextValue {
  workElapsed: number;
  restElapsed: number;
  mode: TimerMode;
  activeSessionId: string | null;
  hasActiveSession: boolean;

  startWork: () => void;
  pauseWork: () => void;
  resumeWork: () => void;
  endShift: () => Promise<void>;

  // Backward-compat aliases used by floating widget
  elapsed: number;
  running: boolean;
  start: () => void;
  pause: () => void;
  reset: () => void;
}

const WorkTimerContext = createContext<WorkTimerContextValue | null>(null);

const STORAGE_KEY = "lumeon-work-timer-v2";

interface TimerState {
  mode: TimerMode;
  workElapsed: number;
  workStartedAt: number | null;
  restElapsed: number;
  restStartedAt: number | null;
  sessionId: string | null;
}

const INITIAL_STATE: TimerState = {
  mode: "idle",
  workElapsed: 0,
  workStartedAt: null,
  restElapsed: 0,
  restStartedAt: null,
  sessionId: null,
};

function loadLocal(): TimerState {
  if (typeof window === "undefined") return INITIAL_STATE;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return INITIAL_STATE;
}

function saveLocal(s: TimerState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
  } catch {}
}

function syncServer(s: TimerState) {
  fetch("/api/timer/work", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      elapsed: s.workElapsed,
      running: s.mode === "work",
      startedAt: s.workStartedAt,
      mode: s.mode,
      restElapsed: s.restElapsed,
      restStartedAt: s.restStartedAt,
      sessionId: s.sessionId,
    }),
  }).catch(() => {});
}

export function WorkTimerProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<TimerMode>("idle");
  const [workElapsed, setWorkElapsed] = useState(0);
  const [restElapsed, setRestElapsed] = useState(0);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const workBaseRef = useRef(0);
  const workStartRef = useRef<number | null>(null);
  const restBaseRef = useRef(0);
  const restStartRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const initialized = useRef(false);

  // ── Restore state ────────────────────────────────────────
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    const apply = (saved: TimerState) => {
      const now = Date.now();

      // Recalculate elapsed if timer was running
      if (saved.mode === "work" && saved.workStartedAt) {
        const extra = Math.floor((now - saved.workStartedAt) / 1000);
        saved.workElapsed += extra;
        saved.workStartedAt = now;
      }
      if (saved.mode === "rest" && saved.restStartedAt) {
        const extra = Math.floor((now - saved.restStartedAt) / 1000);
        saved.restElapsed += extra;
        saved.restStartedAt = now;
      }

      workBaseRef.current = saved.workElapsed;
      workStartRef.current = saved.workStartedAt;
      restBaseRef.current = saved.restElapsed;
      restStartRef.current = saved.restStartedAt;

      setWorkElapsed(saved.workElapsed);
      setRestElapsed(saved.restElapsed);
      setMode(saved.mode);
      setSessionId(saved.sessionId);
      saveLocal(saved);
    };

    fetch("/api/timer/work")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((server) => {
        apply({
          mode: server.mode || "idle",
          workElapsed: server.elapsed || 0,
          workStartedAt: server.startedAt || null,
          restElapsed: server.restElapsed || 0,
          restStartedAt: server.restStartedAt || null,
          sessionId: server.sessionId || null,
        });
      })
      .catch(() => apply(loadLocal()));
  }, []);

  // ── Tick ─────────────────────────────────────────────────
  useEffect(() => {
    if (mode === "work" || mode === "rest") {
      const ref = mode === "work" ? workStartRef : restStartRef;
      const baseRef = mode === "work" ? workBaseRef : restBaseRef;
      const setter = mode === "work" ? setWorkElapsed : setRestElapsed;

      if (!ref.current) ref.current = Date.now();

      intervalRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - ref.current!) / 1000);
        setter(baseRef.current + secs);
      }, 1000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [mode]);

  // ── Persist on change ────────────────────────────────────
  useEffect(() => {
    const state = getState();
    saveLocal(state);
  }, [mode, workElapsed, restElapsed, sessionId]);

  const getState = useCallback((): TimerState => ({
    mode,
    workElapsed: workBaseRef.current,
    workStartedAt: workStartRef.current,
    restElapsed: restBaseRef.current,
    restStartedAt: restStartRef.current,
    sessionId,
  }), [mode, sessionId]);

  // ── Actions ──────────────────────────────────────────────
  const startWork = useCallback(async () => {
    // If idle, create a new session
    let sid = sessionId;
    if (mode === "idle" && !sid) {
      try {
        const res = await fetch("/api/timer/work/sessions", { method: "POST" });
        const data = await res.json();
        sid = data.id;
        setSessionId(sid);
      } catch (err) {
        console.error("Failed to create session:", err);
      }
    }

    // Stop rest timer if active
    if (mode === "rest" && restStartRef.current) {
      const secs = Math.floor((Date.now() - restStartRef.current) / 1000);
      restBaseRef.current += secs;
      setRestElapsed(restBaseRef.current);
    }
    restStartRef.current = null;

    // Start work timer
    workStartRef.current = Date.now();
    setMode("work");

    const state: TimerState = {
      mode: "work",
      workElapsed: workBaseRef.current,
      workStartedAt: workStartRef.current,
      restElapsed: restBaseRef.current,
      restStartedAt: null,
      sessionId: sid,
    };
    saveLocal(state);
    syncServer(state);
  }, [mode, sessionId]);

  const pauseWork = useCallback(() => {
    // Freeze work counter
    if (workStartRef.current) {
      const secs = Math.floor((Date.now() - workStartRef.current) / 1000);
      workBaseRef.current += secs;
      setWorkElapsed(workBaseRef.current);
    }
    workStartRef.current = null;

    // Auto-start rest
    restStartRef.current = Date.now();
    setMode("rest");

    const state: TimerState = {
      mode: "rest",
      workElapsed: workBaseRef.current,
      workStartedAt: null,
      restElapsed: restBaseRef.current,
      restStartedAt: restStartRef.current,
      sessionId,
    };
    saveLocal(state);
    syncServer(state);
  }, [sessionId]);

  const resumeWork = useCallback(() => {
    // Freeze rest counter
    if (restStartRef.current) {
      const secs = Math.floor((Date.now() - restStartRef.current) / 1000);
      restBaseRef.current += secs;
      setRestElapsed(restBaseRef.current);
    }
    restStartRef.current = null;

    // Resume work
    workStartRef.current = Date.now();
    setMode("work");

    const state: TimerState = {
      mode: "work",
      workElapsed: workBaseRef.current,
      workStartedAt: workStartRef.current,
      restElapsed: restBaseRef.current,
      restStartedAt: null,
      sessionId,
    };
    saveLocal(state);
    syncServer(state);
  }, [sessionId]);

  const endShift = useCallback(async () => {
    // Freeze whatever is running
    const now = Date.now();
    if (mode === "work" && workStartRef.current) {
      workBaseRef.current += Math.floor((now - workStartRef.current) / 1000);
    }
    if (mode === "rest" && restStartRef.current) {
      restBaseRef.current += Math.floor((now - restStartRef.current) / 1000);
    }

    const finalWork = workBaseRef.current;
    const finalRest = restBaseRef.current;

    // Save session to server
    if (sessionId) {
      try {
        await fetch("/api/timer/work/sessions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            workSeconds: finalWork,
            restSeconds: finalRest,
          }),
        });
      } catch (err) {
        console.error("Failed to end session:", err);
      }
    }

    // Reset everything
    workBaseRef.current = 0;
    workStartRef.current = null;
    restBaseRef.current = 0;
    restStartRef.current = null;

    setWorkElapsed(0);
    setRestElapsed(0);
    setMode("idle");
    setSessionId(null);

    const state = INITIAL_STATE;
    saveLocal(state);
    syncServer(state);
  }, [mode, sessionId]);

  // ── Backward-compat (used by floating widget) ────────────
  const elapsed = workElapsed;
  const running = mode === "work";
  const start = mode === "rest" ? resumeWork : startWork;
  const pause = pauseWork;
  const reset = endShift;

  return (
    <WorkTimerContext.Provider
      value={{
        workElapsed,
        restElapsed,
        mode,
        activeSessionId: sessionId,
        hasActiveSession: mode !== "idle",
        startWork,
        pauseWork,
        resumeWork,
        endShift,
        // Backward compat
        elapsed,
        running,
        start,
        pause,
        reset,
      }}
    >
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
