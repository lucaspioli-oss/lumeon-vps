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
import type { RealtimeChannel } from "@supabase/supabase-js";
// Constantes leves (sem supabase-js); o cliente realtime em si entra por
// import() dinâmico no effect — tira ~230KB gzip do bundle inicial de todas
// as páginas (LPs anônimas nunca baixam).
import {
  workTimerChannel,
  WORK_TIMER_EVENTS,
} from "@/lib/supabase/realtime-constants";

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

interface ServerTimerState {
  mode?: TimerMode;
  elapsed?: number;
  startedAt?: number | null;
  restElapsed?: number;
  restStartedAt?: number | null;
  sessionId?: string | null;
  updatedAt?: number | null;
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

function syncServer(s: TimerState): Promise<number | null> {
  return fetch("/api/timer/work", {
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
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) =>
      data && typeof data.updatedAt === "number" ? data.updatedAt : null
    )
    .catch(() => null);
}

export function WorkTimerProvider({
  children,
  userId,
}: {
  children: ReactNode;
  userId?: string | null;
}) {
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
  // Last server updatedAt we know about — lets revalidation tell a remote
  // change apart from our own writes (so we don't reset the local tick).
  const serverUpdatedAt = useRef<number | null>(null);
  // Realtime channel used to instantly notify this user's other devices.
  const channelRef = useRef<RealtimeChannel | null>(null);

  // ── State application (shared by mount, sync and revalidation) ──
  const applyTimerState = useCallback((saved: TimerState) => {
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
  }, []);

  const applyServerState = useCallback(
    (server: ServerTimerState) => {
      applyTimerState({
        mode: server.mode || "idle",
        workElapsed: server.elapsed || 0,
        workStartedAt: server.startedAt || null,
        restElapsed: server.restElapsed || 0,
        restStartedAt: server.restStartedAt || null,
        sessionId: server.sessionId || null,
      });
      serverUpdatedAt.current =
        typeof server.updatedAt === "number" ? server.updatedAt : null;
    },
    [applyTimerState]
  );

  // Push local state to the server, remembering its updatedAt so our own write
  // is not mistaken for a remote change on the next revalidation. After the
  // write lands, ping this user's other devices so they refresh instantly.
  const pushServer = useCallback((s: TimerState) => {
    syncServer(s).then((u) => {
      if (u != null) serverUpdatedAt.current = u;
      channelRef.current?.send({
        type: "broadcast",
        event: WORK_TIMER_EVENTS.changed,
        payload: {},
      });
    });
  }, []);

  // ── Restore state on mount ───────────────────────────────
  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;

    fetch("/api/timer/work")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((server) => applyServerState(server))
      .catch(() => applyTimerState(loadLocal()));
  }, [applyServerState, applyTimerState]);

  // ── Cross-device revalidation ────────────────────────────
  // Re-fetch the authoritative state and re-apply it only when the server's
  // updatedAt differs from our last sync (so a running tick is never reset
  // needlessly). Used by the realtime channel and the focus/visibility safety
  // net below.
  const revalidate = useCallback(() => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      return;
    }
    fetch("/api/timer/work")
      .then((res) => (res.ok ? res.json() : null))
      .then((server: ServerTimerState | null) => {
        if (!server) return;
        const su =
          typeof server.updatedAt === "number" ? server.updatedAt : null;
        // Nothing changed remotely → leave the running tick untouched.
        if (
          serverUpdatedAt.current !== null &&
          su !== null &&
          su === serverUpdatedAt.current
        ) {
          return;
        }
        applyServerState(server);
      })
      .catch(() => {});
  }, [applyServerState]);

  // Instant sync: subscribe to this user's work-timer channel. When another
  // device changes the timer it broadcasts `changed`, and we refresh on the
  // spot. Degrades gracefully (no-op) when Realtime env isn't configured.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let cleanup: (() => void) | null = null;

    import("@/lib/supabase/realtime").then(({ getRealtimeClient }) => {
      if (cancelled) return;
      const sb = getRealtimeClient();
      if (!sb) return;

      const channel = sb.channel(workTimerChannel(userId));
      channel.on("broadcast", { event: WORK_TIMER_EVENTS.changed }, () => {
        revalidate();
      });
      channel.subscribe();
      channelRef.current = channel;

      cleanup = () => {
        channelRef.current = null;
        sb.removeChannel(channel);
      };
    }).catch(() => { /* chunk falhou — fallback de foco/visibility cobre */ });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, [userId, revalidate]);

  // Safety net: if the realtime message is missed (connection dropped, device
  // was asleep), reconcile when the tab regains focus/visibility.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") revalidate();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", revalidate);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", revalidate);
    };
  }, [revalidate]);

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
    pushServer(state);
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
    pushServer(state);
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
    pushServer(state);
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
    pushServer(state);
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
