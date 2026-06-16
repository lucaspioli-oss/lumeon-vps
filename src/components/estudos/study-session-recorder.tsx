"use client";

/**
 * Cronômetro + registro de sessão de estudo.
 *
 * O estado do cronômetro persiste em localStorage com timestamp (startedAt):
 * sobrevive a reload, troca de aba e desmonte do componente — o tempo continua
 * contando "de fora" enquanto roda. Também aceita registro manual retroativo
 * ("estudei 45 min sem o app").
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Check, Loader2, PencilLine, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudyPlanDTO, SessionKind } from "@/types/estudos";

const KINDS: { id: SessionKind; label: string }[] = [
  { id: "theory", label: "Teoria" },
  { id: "exercises", label: "Exercícios" },
  { id: "review", label: "Revisão" },
  { id: "simulation", label: "Simulado" },
];

const TIMER_KEY = "lumeon_study_timer_v1";

interface TimerState {
  planId: string;
  /** Epoch ms de quando o cronômetro foi iniciado/retomado; null = pausado. */
  startedAt: number | null;
  /** Segundos acumulados antes da última retomada. */
  accumSec: number;
  subjectId: string;
  topicId: string;
  kind: SessionKind;
}

function loadTimer(planId: string): TimerState | null {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    if (!raw) return null;
    const state = JSON.parse(raw) as TimerState;
    if (state.planId !== planId) return null;
    return state;
  } catch {
    return null;
  }
}

function saveTimer(state: TimerState | null) {
  try {
    if (state === null) localStorage.removeItem(TIMER_KEY);
    else localStorage.setItem(TIMER_KEY, JSON.stringify(state));
  } catch {
    /* quota/privado — segue sem persistência */
  }
}

function elapsedSec(state: Pick<TimerState, "startedAt" | "accumSec">): number {
  const live = state.startedAt ? Math.floor((Date.now() - state.startedAt) / 1000) : 0;
  return state.accumSec + Math.max(0, live);
}

function fmt(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export interface SessionSavedInfo {
  xp: number;
  coins: number;
  reviewScheduled: boolean;
  reviewCompleted: boolean;
  weekGoalReached: boolean;
}

export function StudySessionRecorder({
  plan,
  suggestedSubjectId,
  onSaved,
}: {
  plan: StudyPlanDTO;
  /** Matéria sugerida pelo ciclo (pré-seleciona, usuário pode trocar). */
  suggestedSubjectId?: string | null;
  onSaved: (info?: SessionSavedInfo) => void;
}) {
  const restored = useMemo(() => (typeof window !== "undefined" ? loadTimer(plan.id) : null), [plan.id]);

  const [subjectId, setSubjectId] = useState<string>(
    restored?.subjectId ?? suggestedSubjectId ?? plan.subjects[0]?.id ?? "",
  );
  const [topicId, setTopicId] = useState<string>(restored?.topicId ?? "");
  const [kind, setKind] = useState<SessionKind>(restored?.kind ?? "theory");
  const [startedAt, setStartedAt] = useState<number | null>(restored?.startedAt ?? null);
  const [accumSec, setAccumSec] = useState(restored?.accumSec ?? 0);
  const [seconds, setSeconds] = useState(() => (restored ? elapsedSec(restored) : 0));
  const [manualMode, setManualMode] = useState(false);
  const [manualMinutes, setManualMinutes] = useState("");
  const [questionsTotal, setQuestionsTotal] = useState("");
  const [questionsCorrect, setQuestionsCorrect] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const running = startedAt !== null;
  const subject = plan.subjects.find((s) => s.id === subjectId);
  const showQuestions = kind === "exercises" || kind === "simulation";
  const visibleTopics = subject?.topics ?? [];

  // Se a sugestão do ciclo mudou e não há cronômetro em andamento, acompanha
  useEffect(() => {
    if (!restored && suggestedSubjectId && seconds === 0 && !running) {
      setSubjectId(suggestedSubjectId);
      setTopicId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [suggestedSubjectId]);

  // Persiste o estado de controle a cada mudança (não a cada tick)
  useEffect(() => {
    if (seconds === 0 && !running) {
      saveTimer(null);
      return;
    }
    saveTimer({ planId: plan.id, startedAt, accumSec, subjectId, topicId, kind });
  }, [plan.id, startedAt, accumSec, subjectId, topicId, kind, seconds, running]);

  // Tick derivado do timestamp — correto mesmo se o tab dormiu
  useEffect(() => {
    if (running) {
      const tick = () => setSeconds(elapsedSec({ startedAt, accumSec }));
      tick();
      timerRef.current = setInterval(tick, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [running, startedAt, accumSec]);

  const toggle = () => {
    if (running) {
      setAccumSec(elapsedSec({ startedAt, accumSec }));
      setStartedAt(null);
    } else {
      setStartedAt(Date.now());
    }
  };

  const reset = useCallback(() => {
    setStartedAt(null);
    setAccumSec(0);
    setSeconds(0);
    saveTimer(null);
  }, []);

  const save = async (durationSec: number) => {
    if (durationSec < 30) {
      setFeedback({ text: "Estude pelo menos 1 minuto antes de registrar.", ok: false });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/estudos/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          subjectId: subjectId || null,
          topicId: topicId || null,
          durationSec,
          kind,
          questionsTotal: showQuestions && questionsTotal ? Number(questionsTotal) : null,
          questionsCorrect: showQuestions && questionsCorrect ? Number(questionsCorrect) : null,
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();

      const parts = [`Sessão registrada! +${data.xp} XP${data.coins ? ` · +${data.coins} 🪙` : ""}`];
      if (data.reviewCompleted) parts.push("Revisão do tópico concluída ✓");
      else if (data.reviewScheduled) parts.push("1ª revisão agendada para amanhã 🔁");
      if (data.weekGoalReached) parts.push("🎯 Meta semanal batida!");
      setFeedback({ text: parts.join(" · "), ok: true });

      reset();
      setManualMinutes("");
      setManualMode(false);
      setQuestionsTotal("");
      setQuestionsCorrect("");
      onSaved({
        xp: data.xp,
        coins: data.coins,
        reviewScheduled: !!data.reviewScheduled,
        reviewCompleted: !!data.reviewCompleted,
        weekGoalReached: !!data.weekGoalReached,
      });
    } catch {
      setFeedback({ text: "Não consegui registrar a sessão. Tente novamente.", ok: false });
    } finally {
      setSaving(false);
    }
  };

  if (plan.subjects.length === 0) {
    return (
      <p className="text-sm text-zinc-500 text-center py-10">
        Adicione matérias no seu plano antes de registrar sessões.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {/* Cronômetro */}
      <div className="rounded-2xl bg-surface-card border border-zinc-800 p-6 text-center">
        {manualMode ? (
          <div className="space-y-3">
            <p className="text-sm text-zinc-400">Estudou sem o cronômetro? Registre o tempo:</p>
            <div className="flex items-center justify-center gap-2">
              <input
                type="number"
                min={1}
                max={600}
                value={manualMinutes}
                onChange={(e) => setManualMinutes(e.target.value)}
                placeholder="45"
                autoFocus
                className="w-24 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-center text-lg font-bold text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
              />
              <span className="text-sm text-zinc-400">minutos</span>
            </div>
            <div className="flex items-center justify-center gap-3">
              <button
                onClick={() => setManualMode(false)}
                className="text-sm font-medium text-zinc-400 hover:text-zinc-200 px-3 py-2 transition-colors"
              >
                Voltar ao cronômetro
              </button>
              <button
                onClick={() => save(Math.round(Number(manualMinutes) * 60))}
                disabled={saving || !manualMinutes || Number(manualMinutes) < 1}
                className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 transition-colors"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                Registrar
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="text-5xl font-bold tabular-nums text-zinc-100 tracking-tight">{fmt(seconds)}</div>
            {running && (
              <p className="mt-1 text-[11px] text-zinc-600">
                Pode navegar pelo app — o cronômetro continua contando.
              </p>
            )}
            <div className="mt-5 flex items-center justify-center gap-3 flex-wrap">
              <button
                onClick={toggle}
                className={cn(
                  "flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-colors",
                  running
                    ? "bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25"
                    : "bg-indigo-500 text-white hover:bg-indigo-400 shadow-[0_0_20px_-4px_rgba(99,102,241,0.6)]",
                )}
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {running ? "Pausar" : seconds > 0 ? "Continuar" : "Iniciar"}
              </button>
              {seconds > 0 && (
                <button
                  onClick={reset}
                  className="flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-medium text-zinc-400 border border-zinc-800 hover:text-zinc-200 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" /> Zerar
                </button>
              )}
              {seconds >= 30 && (
                <button
                  onClick={() => save(elapsedSec({ startedAt, accumSec }))}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 disabled:opacity-40 transition-colors"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Concluir
                </button>
              )}
            </div>
            {seconds === 0 && (
              <button
                onClick={() => setManualMode(true)}
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                <PencilLine className="w-3.5 h-3.5" /> Estudei sem o cronômetro
              </button>
            )}
          </>
        )}
      </div>

      {/* O que estudou */}
      <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4 space-y-4">
        <label className="block">
          <span className="block text-xs font-medium text-zinc-400 mb-1.5">Matéria</span>
          <select
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
              setTopicId("");
            }}
            className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
          >
            {plan.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        {/* Tópico em chips visíveis — é ele que liga a sessão à revisão espaçada */}
        {visibleTopics.length > 0 && (
          <div>
            <span className="block text-xs font-medium text-zinc-400 mb-1.5">Tópico estudado</span>
            <div className="flex flex-wrap gap-1.5">
              {visibleTopics.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTopicId(topicId === t.id ? "" : t.id)}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors",
                    topicId === t.id
                      ? "bg-indigo-500/20 text-indigo-200 border-indigo-500/50"
                      : "bg-zinc-900/40 text-zinc-400 border-zinc-800 hover:text-zinc-200 hover:border-zinc-700",
                  )}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {!topicId && kind !== "review" && (
              <p className="mt-2 flex items-start gap-1.5 text-[11px] text-amber-400/90">
                <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-px" />
                Sem tópico selecionado, a revisão automática (1·7·30·90 dias) não é agendada.
              </p>
            )}
          </div>
        )}

        <div>
          <span className="block text-xs font-medium text-zinc-400 mb-1.5">Tipo</span>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => (
              <button
                key={k.id}
                onClick={() => setKind(k.id)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors",
                  kind === k.id
                    ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                    : "bg-zinc-900/40 text-zinc-400 border-zinc-800 hover:text-zinc-200",
                )}
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === "review" && topicId && (
            <p className="mt-2 text-[11px] text-emerald-400/90">
              Revisão com tópico: se houver revisão pendente dele hoje, ela será concluída junto. ✓
            </p>
          )}
        </div>

        {showQuestions && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Questões</span>
              <input
                type="number"
                min={0}
                value={questionsTotal}
                onChange={(e) => setQuestionsTotal(e.target.value)}
                placeholder="Ex: 20"
                className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Acertos</span>
              <input
                type="number"
                min={0}
                value={questionsCorrect}
                onChange={(e) => setQuestionsCorrect(e.target.value)}
                placeholder="Ex: 16"
                className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
              />
            </label>
          </div>
        )}

        {feedback && (
          <p className={cn("text-sm", feedback.ok ? "text-emerald-400" : "text-amber-400")}>{feedback.text}</p>
        )}
      </div>
    </div>
  );
}
