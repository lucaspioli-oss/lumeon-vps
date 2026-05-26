"use client";

/** Wizard de geração de plano por IA (Fase 4). 3 passos → POST /generate. */

import { useState } from "react";
import { Sparkles, X, ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StudyPlanDTO, StudentType, PlanLevel, WeekDay } from "@/types/estudos";

const STUDENT_TYPES: { id: StudentType; label: string; emoji: string }[] = [
  { id: "vestibular", label: "Vestibular / ENEM", emoji: "🎓" },
  { id: "concurso", label: "Concurso", emoji: "⚖️" },
  { id: "faculdade", label: "Faculdade", emoji: "🏛️" },
  { id: "escola", label: "Escola", emoji: "📐" },
  { id: "livre", label: "Livre / Autodidata", emoji: "🧭" },
];

const LEVELS: { id: PlanLevel; label: string }[] = [
  { id: "scratch", label: "Começando do zero" },
  { id: "reviewing", label: "Revisando" },
  { id: "final_stretch", label: "Reta final" },
];

const WEEK_DAYS: { id: WeekDay; label: string }[] = [
  { id: "mon", label: "Seg" }, { id: "tue", label: "Ter" }, { id: "wed", label: "Qua" },
  { id: "thu", label: "Qui" }, { id: "fri", label: "Sex" }, { id: "sat", label: "Sáb" }, { id: "sun", label: "Dom" },
];

export function StudyWizard({ onClose, onCreated }: { onClose: () => void; onCreated: (p: StudyPlanDTO) => void }) {
  const [step, setStep] = useState(0);
  const [studentType, setStudentType] = useState<StudentType>("vestibular");
  const [goal, setGoal] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [weeklyHours, setWeeklyHours] = useState("12");
  const [studyDays, setStudyDays] = useState<WeekDay[]>(["mon", "tue", "wed", "thu", "fri"]);
  const [level, setLevel] = useState<PlanLevel>("scratch");
  const [subjectsText, setSubjectsText] = useState("");
  const [editalText, setEditalText] = useState("");
  const [weakText, setWeakText] = useState("");
  const [generating, setGenerating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const toggleDay = (d: WeekDay) =>
    setStudyDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  const needsSubjects = studentType === "faculdade" || studentType === "escola" || studentType === "livre";
  const isConcurso = studentType === "concurso";

  const generate = async () => {
    setGenerating(true);
    setErr(null);
    try {
      const res = await fetch("/api/estudos/plan/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentType,
          goal: goal.trim() || STUDENT_TYPES.find((s) => s.id === studentType)?.label,
          targetDate: targetDate || null,
          weeklyHours: Number(weeklyHours) || 10,
          studyDays,
          level,
          subjects: subjectsText.split(",").map((s) => s.trim()).filter(Boolean),
          editalText: editalText.trim() || undefined,
          weakSubjects: weakText.split(",").map((s) => s.trim()).filter(Boolean),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falha ao gerar");
      onCreated(data.plan);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Falha ao gerar o plano.");
      setGenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div className="w-full sm:max-w-lg bg-surface-card border border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-indigo-400" />
            <h3 className="font-bold text-zinc-100">Gerar plano com IA</h3>
          </div>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300"><X className="w-5 h-5" /></button>
        </div>

        {/* Progresso */}
        <div className="flex gap-1.5 px-5 pt-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-indigo-500" : "bg-zinc-800")} />
          ))}
        </div>

        {/* Conteúdo */}
        <div className="p-5 overflow-y-auto space-y-4">
          {step === 0 && (
            <>
              <div>
                <span className="block text-xs font-medium text-zinc-400 mb-2">O que você está estudando?</span>
                <div className="grid grid-cols-2 gap-2">
                  {STUDENT_TYPES.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setStudentType(s.id)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors text-left",
                        studentType === s.id
                          ? "bg-indigo-500/15 text-indigo-200 border-indigo-500/40"
                          : "bg-zinc-900/40 text-zinc-300 border-zinc-800 hover:border-zinc-700",
                      )}
                    >
                      <span>{s.emoji}</span> {s.label}
                    </button>
                  ))}
                </div>
              </div>
              <WizardField label="Nome / objetivo">
                <input
                  value={goal} onChange={(e) => setGoal(e.target.value)}
                  placeholder="Ex: ENEM 2026, Concurso TJ-SP, Cálculo I…"
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
                />
              </WizardField>
              <WizardField label="Data da prova/meta (opcional)">
                <input
                  type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)}
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
                />
              </WizardField>
            </>
          )}

          {step === 1 && (
            <>
              <WizardField label="Horas de estudo por semana">
                <input
                  type="number" min={1} value={weeklyHours} onChange={(e) => setWeeklyHours(e.target.value)}
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
                />
              </WizardField>
              <WizardField label="Dias de estudo">
                <div className="flex flex-wrap gap-2">
                  {WEEK_DAYS.map((d) => (
                    <button
                      key={d.id} onClick={() => toggleDay(d.id)}
                      className={cn(
                        "w-11 h-9 rounded-lg text-xs font-medium border transition-colors",
                        studyDays.includes(d.id)
                          ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                          : "bg-zinc-900/40 text-zinc-500 border-zinc-800",
                      )}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </WizardField>
              <WizardField label="Seu momento">
                <div className="flex flex-wrap gap-2">
                  {LEVELS.map((l) => (
                    <button
                      key={l.id} onClick={() => setLevel(l.id)}
                      className={cn(
                        "px-3 py-2 rounded-lg text-sm font-medium border transition-colors",
                        level === l.id
                          ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                          : "bg-zinc-900/40 text-zinc-400 border-zinc-800",
                      )}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </WizardField>
            </>
          )}

          {step === 2 && (
            <>
              {isConcurso && (
                <WizardField label="Cole o edital (opcional — a IA extrai as disciplinas)">
                  <textarea
                    value={editalText} onChange={(e) => setEditalText(e.target.value)}
                    rows={4} placeholder="Cole aqui a lista de disciplinas e tópicos do edital…"
                    className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50 resize-none"
                  />
                </WizardField>
              )}
              {needsSubjects && (
                <WizardField label="Quais matérias? (separe por vírgula)">
                  <input
                    value={subjectsText} onChange={(e) => setSubjectsText(e.target.value)}
                    placeholder="Ex: Cálculo, Física, Programação"
                    className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
                  />
                </WizardField>
              )}
              {!needsSubjects && !isConcurso && (
                <p className="text-sm text-zinc-400">
                  A IA já conhece as matérias do seu objetivo e vai montá-las automaticamente. 🎯
                </p>
              )}
              <WizardField label="Onde você tem mais dificuldade? (opcional, separe por vírgula)">
                <input
                  value={weakText} onChange={(e) => setWeakText(e.target.value)}
                  placeholder="Ex: Matemática, Química"
                  className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
                />
              </WizardField>
              {err && <p className="text-sm text-red-400">{err}</p>}
            </>
          )}
        </div>

        {/* Navegação */}
        <div className="flex items-center justify-between gap-3 p-5 border-t border-zinc-800">
          <button
            onClick={() => (step === 0 ? onClose() : setStep((s) => s - 1))}
            disabled={generating}
            className="flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-zinc-200 px-3 py-2"
          >
            <ChevronLeft className="w-4 h-4" /> {step === 0 ? "Cancelar" : "Voltar"}
          </button>
          {step < 2 ? (
            <button
              onClick={() => setStep((s) => s + 1)}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-5 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Próximo <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={generate}
              disabled={generating}
              className="flex items-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_-4px_rgba(99,102,241,0.6)] transition-colors"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {generating ? "Gerando…" : "Gerar plano"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function WizardField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-zinc-400 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
