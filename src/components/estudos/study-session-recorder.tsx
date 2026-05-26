"use client";

/** Aba "Estudar": cronômetro + registro de sessão de estudo. Fase 2. */

import { useEffect, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudyPlanDTO, SessionKind } from "@/types/estudos";

const KINDS: { id: SessionKind; label: string }[] = [
  { id: "theory", label: "Teoria" },
  { id: "exercises", label: "Exercícios" },
  { id: "review", label: "Revisão" },
  { id: "simulation", label: "Simulado" },
];

function fmt(totalSec: number): string {
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function StudySessionRecorder({ plan, onSaved }: { plan: StudyPlanDTO; onSaved: () => void }) {
  const [subjectId, setSubjectId] = useState<string>(plan.subjects[0]?.id ?? "");
  const [topicId, setTopicId] = useState<string>("");
  const [kind, setKind] = useState<SessionKind>("theory");
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const [questionsTotal, setQuestionsTotal] = useState("");
  const [questionsCorrect, setQuestionsCorrect] = useState("");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const subject = plan.subjects.find((s) => s.id === subjectId);
  const showQuestions = kind === "exercises" || kind === "simulation";

  useEffect(() => {
    if (running) {
      timerRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running]);

  const reset = () => { setRunning(false); setSeconds(0); };

  const save = async () => {
    if (seconds < 30) { setFeedback("Estude pelo menos 30 segundos antes de registrar."); return; }
    setSaving(true);
    setRunning(false);
    setFeedback(null);
    try {
      const res = await fetch("/api/estudos/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: plan.id,
          subjectId: subjectId || null,
          topicId: topicId || null,
          durationSec: seconds,
          kind,
          questionsTotal: showQuestions && questionsTotal ? Number(questionsTotal) : null,
          questionsCorrect: showQuestions && questionsCorrect ? Number(questionsCorrect) : null,
        }),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setFeedback(`Sessão registrada! +${data.xp} XP${data.coins ? ` · +${data.coins} 🪙` : ""}`);
      reset();
      setQuestionsTotal("");
      setQuestionsCorrect("");
      onSaved();
    } catch {
      setFeedback("Não consegui registrar a sessão. Tente novamente.");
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
    <div className="space-y-5">
      {/* Cronômetro */}
      <div className="rounded-2xl bg-surface-card border border-zinc-800 p-6 text-center">
        <div className="text-5xl font-bold tabular-nums text-zinc-100 tracking-tight">{fmt(seconds)}</div>
        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            onClick={() => setRunning((r) => !r)}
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
        </div>
      </div>

      {/* O que estudou */}
      <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-xs font-medium text-zinc-400 mb-1.5">Matéria</span>
            <select
              value={subjectId}
              onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); }}
              className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
            >
              {plan.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="block text-xs font-medium text-zinc-400 mb-1.5">Tópico (opcional)</span>
            <select
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
            >
              <option value="">—</option>
              {subject?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        </div>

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
        </div>

        {showQuestions && (
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Questões</span>
              <input
                type="number" min={0} value={questionsTotal}
                onChange={(e) => setQuestionsTotal(e.target.value)}
                placeholder="Ex: 20"
                className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-zinc-400 mb-1.5">Acertos</span>
              <input
                type="number" min={0} value={questionsCorrect}
                onChange={(e) => setQuestionsCorrect(e.target.value)}
                placeholder="Ex: 16"
                className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
              />
            </label>
          </div>
        )}

        {feedback && (
          <p className={cn("text-sm", feedback.startsWith("Sessão") ? "text-emerald-400" : "text-amber-400")}>
            {feedback}
          </p>
        )}

        <button
          onClick={save}
          disabled={saving || seconds < 30}
          className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-40 py-2.5 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
          Registrar sessão
        </button>
      </div>
    </div>
  );
}
