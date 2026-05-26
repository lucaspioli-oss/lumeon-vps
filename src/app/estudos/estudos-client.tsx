"use client";

/**
 * Módulo Estudos — Fase 1 (plano manual: matérias e tópicos).
 * Sessões/progresso (Fase 2), revisão espaçada (Fase 3) e wizard IA (Fase 4)
 * entram nas próximas fases. Ver docs/ESTUDOS-MODULE.md.
 *
 * Textos em pt-BR direto (i18n do módulo é dívida planejada — ver projeto i18n).
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  GraduationCap,
  Plus,
  Trash2,
  Target,
  CalendarDays,
  Clock,
  Loader2,
  BookOpen,
  Sparkles,
  X,
  ListTodo,
  Timer,
  RotateCcw,
  History,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type {
  StudyPlanDTO,
  StudySubjectDTO,
  StudyTopicDTO,
  StudentType,
  TopicStatus,
} from "@/types/estudos";
import { StudySessionRecorder } from "@/components/estudos/study-session-recorder";
import { StudyReviews } from "@/components/estudos/study-reviews";
import { StudyHistory } from "@/components/estudos/study-history";
import { StudyWizard } from "@/components/estudos/study-wizard";

type SubTab = "plano" | "estudar" | "revisoes" | "historico";

/* ------------------------------------------------------------------ */
/*  Constantes de apresentação                                         */
/* ------------------------------------------------------------------ */

const STUDENT_TYPE_LABELS: Record<StudentType, string> = {
  vestibular: "Vestibular / ENEM",
  concurso: "Concurso",
  faculdade: "Faculdade",
  escola: "Escola",
  livre: "Livre / Autodidata",
};

const SUBJECT_COLORS = [
  "#8B5CF6", "#00E5FF", "#FF2E9F", "#34D399",
  "#FBBF24", "#F87171", "#60A5FA", "#A78BFA",
];

const TOPIC_STATUS: Record<TopicStatus, { label: string; cls: string; next: TopicStatus }> = {
  todo: { label: "A estudar", cls: "bg-zinc-800 text-zinc-400 border-zinc-700", next: "studying" },
  studying: { label: "Estudando", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30", next: "done" },
  done: { label: "Concluído", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", next: "mastered" },
  mastered: { label: "Dominado", cls: "bg-violet-500/15 text-violet-300 border-violet-500/40", next: "todo" },
};

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

/* ------------------------------------------------------------------ */
/*  Componente principal                                               */
/* ------------------------------------------------------------------ */

export default function EstudosClient() {
  const [plans, setPlans] = useState<StudyPlanDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showWizard, setShowWizard] = useState(false);
  const [addingSubject, setAddingSubject] = useState(false);
  const [subTab, setSubTab] = useState<SubTab>("plano");
  const [reviewCount, setReviewCount] = useState(0);

  const refreshReviewCount = useCallback(async () => {
    try {
      const res = await fetch("/api/estudos/reviews");
      const data = await res.json();
      setReviewCount((data.reviews ?? []).length);
    } catch { /* silencioso */ }
  }, []);

  useEffect(() => { refreshReviewCount(); }, [refreshReviewCount]);

  const loadPlans = useCallback(async () => {
    try {
      const res = await fetch("/api/estudos/plan");
      if (!res.ok) throw new Error("Falha ao carregar");
      const data = await res.json();
      const list: StudyPlanDTO[] = data.plans ?? [];
      setPlans(list);
      setSelectedId((prev) => prev && list.some((p) => p.id === prev) ? prev : list[0]?.id ?? null);
    } catch {
      setError("Não consegui carregar seus planos. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadPlans(); }, [loadPlans]);

  const plan = useMemo(
    () => plans.find((p) => p.id === selectedId) ?? null,
    [plans, selectedId],
  );

  /* ---- mutações ---- */

  const patchTopic = useCallback(async (topicId: string, body: Partial<{ status: TopicStatus; name: string }>) => {
    setPlans((prev) => prev.map((p) => ({
      ...p,
      subjects: p.subjects.map((s) => ({
        ...s,
        topics: s.topics.map((t) => t.id === topicId ? { ...t, ...body } as StudyTopicDTO : t),
      })),
    })));
    await fetch(`/api/estudos/topics/${topicId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }, []);

  const deleteTopic = useCallback(async (topicId: string) => {
    setPlans((prev) => prev.map((p) => ({
      ...p,
      subjects: p.subjects.map((s) => ({ ...s, topics: s.topics.filter((t) => t.id !== topicId) })),
    })));
    await fetch(`/api/estudos/topics/${topicId}`, { method: "DELETE" });
  }, []);

  const addTopic = useCallback(async (subjectId: string, name: string) => {
    const res = await fetch("/api/estudos/topics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subjectId, name }),
    });
    if (!res.ok) return;
    const { topic } = await res.json();
    setPlans((prev) => prev.map((p) => ({
      ...p,
      subjects: p.subjects.map((s) => s.id === subjectId ? { ...s, topics: [...s.topics, topic] } : s),
    })));
  }, []);

  const deleteSubject = useCallback(async (subjectId: string) => {
    setPlans((prev) => prev.map((p) => ({ ...p, subjects: p.subjects.filter((s) => s.id !== subjectId) })));
    await fetch(`/api/estudos/subjects/${subjectId}`, { method: "DELETE" });
  }, []);

  /* ---- progresso ---- */

  const progress = useMemo(() => {
    if (!plan) return { total: 0, done: 0, pct: 0 };
    const topics = plan.subjects.flatMap((s) => s.topics);
    const done = topics.filter((t) => t.status === "done" || t.status === "mastered").length;
    return { total: topics.length, done, pct: topics.length ? Math.round((done / topics.length) * 100) : 0 };
  }, [plan]);

  /* ---- render ---- */

  return (
    <div className="min-h-screen bg-surface-base pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-surface-base/95 backdrop-blur border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 pt-4 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="grid place-items-center w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 shadow-[0_0_18px_-4px_rgba(99,102,241,0.5)]">
              <GraduationCap className="w-5 h-5 text-indigo-400" />
            </span>
            <h1 className="text-lg font-bold text-zinc-100">Estudos</h1>
          </div>
          {plan && (
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowWizard(true)}
                className="text-xs font-medium text-indigo-300 hover:text-indigo-200 flex items-center gap-1"
              >
                <Sparkles className="w-3.5 h-3.5" /> IA
              </button>
              <button
                onClick={() => setShowCreate(true)}
                className="text-xs font-medium text-zinc-400 hover:text-zinc-200 flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Manual
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : !plan ? (
          <EmptyState onCreate={() => setShowCreate(true)} onGenerate={() => setShowWizard(true)} />
        ) : (
          <div className="space-y-6">
            {/* Seletor de plano (se houver mais de um) */}
            {plans.length > 1 && (
              <div className="flex gap-2 overflow-x-auto scrollbar-hide -mx-1 px-1">
                {plans.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap border transition-colors",
                      p.id === selectedId
                        ? "bg-indigo-500/15 text-indigo-300 border-indigo-500/40"
                        : "bg-surface-card text-zinc-400 border-zinc-800 hover:text-zinc-200",
                    )}
                  >
                    {p.title}
                  </button>
                ))}
              </div>
            )}

            <PlanHeader plan={plan} progress={progress} />

            <SubTabsBar value={subTab} onChange={setSubTab} reviewCount={reviewCount} />

            {subTab === "plano" && (
              <div className="space-y-3">
                {plan.subjects.length === 0 && (
                  <p className="text-sm text-zinc-500 text-center py-6">
                    Nenhuma matéria ainda. Adicione a primeira abaixo.
                  </p>
                )}
                {plan.subjects.map((subject) => (
                  <SubjectCard
                    key={subject.id}
                    subject={subject}
                    onAddTopic={addTopic}
                    onAdvanceTopic={(t) => patchTopic(t.id, { status: TOPIC_STATUS[t.status].next })}
                    onDeleteTopic={deleteTopic}
                    onDeleteSubject={() => deleteSubject(subject.id)}
                  />
                ))}

                <button
                  onClick={() => setAddingSubject(true)}
                  className="w-full rounded-xl border border-dashed border-zinc-700 hover:border-indigo-500/50 hover:bg-indigo-500/5 py-3 text-sm font-medium text-zinc-400 hover:text-indigo-300 transition-colors flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Adicionar matéria
                </button>
              </div>
            )}

            {subTab === "estudar" && (
              <StudySessionRecorder plan={plan} onSaved={() => { loadPlans(); refreshReviewCount(); }} />
            )}

            {subTab === "revisoes" && (
              <StudyReviews onChange={refreshReviewCount} />
            )}

            {subTab === "historico" && (
              <StudyHistory key={plan.id} planId={plan.id} />
            )}
          </div>
        )}
      </div>

      {showCreate && (
        <CreatePlanModal
          onClose={() => setShowCreate(false)}
          onCreated={(p) => {
            setPlans((prev) => [p, ...prev]);
            setSelectedId(p.id);
            setShowCreate(false);
          }}
        />
      )}

      {showWizard && (
        <StudyWizard
          onClose={() => setShowWizard(false)}
          onCreated={(p) => {
            setPlans((prev) => [p, ...prev]);
            setSelectedId(p.id);
            setShowWizard(false);
            setSubTab("plano");
          }}
        />
      )}

      {addingSubject && plan && (
        <AddSubjectModal
          planId={plan.id}
          existingCount={plan.subjects.length}
          onClose={() => setAddingSubject(false)}
          onCreated={(subject) => {
            setPlans((prev) => prev.map((p) => p.id === plan.id ? { ...p, subjects: [...p.subjects, subject] } : p));
            setAddingSubject(false);
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Barra de sub-tabs                                                  */
/* ------------------------------------------------------------------ */

const SUB_TABS: { id: SubTab; label: string; icon: typeof ListTodo }[] = [
  { id: "plano", label: "Plano", icon: ListTodo },
  { id: "estudar", label: "Estudar", icon: Timer },
  { id: "revisoes", label: "Revisões", icon: RotateCcw },
  { id: "historico", label: "Histórico", icon: History },
];

function SubTabsBar({ value, onChange, reviewCount }: { value: SubTab; onChange: (t: SubTab) => void; reviewCount: number }) {
  return (
    <div className="flex gap-1 p-1 rounded-xl bg-zinc-900/60 border border-zinc-800 overflow-x-auto scrollbar-hide">
      {SUB_TABS.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onChange(tab.id)}
            className={cn(
              "relative flex items-center gap-1.5 flex-1 justify-center px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors",
              active ? "bg-indigo-500/15 text-indigo-300" : "text-zinc-400 hover:text-zinc-200",
            )}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
            {tab.id === "revisoes" && reviewCount > 0 && (
              <span className="ml-0.5 grid place-items-center min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-500 text-white text-[10px] font-bold">
                {reviewCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Empty state                                                        */
/* ------------------------------------------------------------------ */

function EmptyState({ onCreate, onGenerate }: { onCreate: () => void; onGenerate: () => void }) {
  return (
    <div className="text-center py-16 px-4">
      <span className="mx-auto grid place-items-center w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500/20 to-violet-500/10 border border-indigo-500/30 shadow-[0_0_30px_-6px_rgba(99,102,241,0.5)] mb-5">
        <BookOpen className="w-8 h-8 text-indigo-300" />
      </span>
      <h2 className="text-xl font-bold text-zinc-100 mb-2">Monte seu plano de estudos</h2>
      <p className="text-sm text-zinc-400 max-w-sm mx-auto mb-6">
        Deixe a IA montar um plano completo a partir do seu objetivo, ou crie o seu do zero.
      </p>
      <div className="flex flex-col items-center gap-3">
        <button
          onClick={onGenerate}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-5 py-2.5 text-sm font-semibold text-white shadow-[0_0_20px_-4px_rgba(99,102,241,0.6)] transition-colors"
        >
          <Sparkles className="w-4 h-4" /> Gerar plano com IA
        </button>
        <button
          onClick={onCreate}
          className="inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          <Plus className="w-4 h-4" /> Prefiro montar manualmente
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Cabeçalho do plano                                                 */
/* ------------------------------------------------------------------ */

function PlanHeader({ plan, progress }: { plan: StudyPlanDTO; progress: { total: number; done: number; pct: number } }) {
  const days = daysUntil(plan.targetDate);
  return (
    <div className="rounded-2xl bg-surface-card border border-zinc-800 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">{plan.title}</h2>
          <span className="inline-block mt-1 text-xs font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 rounded-full px-2 py-0.5">
            {STUDENT_TYPE_LABELS[plan.studentType]}
          </span>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        {days !== null && (
          <span className="flex items-center gap-1.5 text-zinc-300">
            <CalendarDays className="w-4 h-4 text-indigo-400" />
            {days > 0 ? `${days} dias até a meta` : days === 0 ? "É hoje!" : "Meta vencida"}
          </span>
        )}
        {plan.weeklyHours && (
          <span className="flex items-center gap-1.5 text-zinc-300">
            <Clock className="w-4 h-4 text-indigo-400" />
            {plan.weeklyHours}h / semana
          </span>
        )}
        <span className="flex items-center gap-1.5 text-zinc-300">
          <Target className="w-4 h-4 text-indigo-400" />
          {progress.done}/{progress.total} tópicos
        </span>
      </div>

      {/* Barra de cobertura */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
          <span>Progresso</span>
          <span className="font-semibold text-indigo-300">{progress.pct}%</span>
        </div>
        <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-500 to-violet-400 transition-all"
            style={{ width: `${progress.pct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Card de matéria                                                    */
/* ------------------------------------------------------------------ */

function SubjectCard({
  subject,
  onAddTopic,
  onAdvanceTopic,
  onDeleteTopic,
  onDeleteSubject,
}: {
  subject: StudySubjectDTO;
  onAddTopic: (subjectId: string, name: string) => void;
  onAdvanceTopic: (topic: StudyTopicDTO) => void;
  onDeleteTopic: (topicId: string) => void;
  onDeleteSubject: () => void;
}) {
  const [newTopic, setNewTopic] = useState("");
  const color = subject.color ?? "#8B5CF6";

  const submit = () => {
    const name = newTopic.trim();
    if (!name) return;
    onAddTopic(subject.id, name);
    setNewTopic("");
  };

  return (
    <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
          <h3 className="font-semibold text-zinc-100 truncate">{subject.name}</h3>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <span className="text-[11px] text-zinc-500" title="Peso / Dificuldade">
            P{subject.weight} · D{subject.difficulty}
          </span>
          <button
            onClick={onDeleteSubject}
            className="text-zinc-600 hover:text-red-400 transition-colors"
            aria-label="Remover matéria"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Tópicos */}
      <div className="mt-3 flex flex-wrap gap-2">
        {subject.topics.map((topic) => {
          const st = TOPIC_STATUS[topic.status];
          return (
            <span
              key={topic.id}
              className={cn("group inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium", st.cls)}
            >
              <button onClick={() => onAdvanceTopic(topic)} className="flex items-center gap-1.5" title={`${st.label} — clique para avançar`}>
                <span className="w-1.5 h-1.5 rounded-full bg-current opacity-70" />
                {topic.name}
              </button>
              <button
                onClick={() => onDeleteTopic(topic.id)}
                className="opacity-0 group-hover:opacity-100 hover:text-red-400 transition-opacity"
                aria-label="Remover tópico"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          );
        })}
      </div>

      {/* Adicionar tópico */}
      <div className="mt-3 flex items-center gap-2">
        <input
          value={newTopic}
          onChange={(e) => setNewTopic(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
          placeholder="Novo tópico…"
          className="flex-1 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
        />
        <button
          onClick={submit}
          disabled={!newTopic.trim()}
          className="rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25 disabled:opacity-40 px-2.5 py-1.5 transition-colors"
          aria-label="Adicionar tópico"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Modais                                                             */
/* ------------------------------------------------------------------ */

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div
        className="w-full sm:max-w-md bg-surface-card border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-zinc-100">{title}</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300" aria-label="Fechar">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function CreatePlanModal({ onClose, onCreated }: { onClose: () => void; onCreated: (p: StudyPlanDTO) => void }) {
  const [title, setTitle] = useState("");
  const [studentType, setStudentType] = useState<StudentType>("vestibular");
  const [targetDate, setTargetDate] = useState("");
  const [weeklyHours, setWeeklyHours] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (!title.trim()) { setErr("Dê um nome ao plano (ex: ENEM 2026)."); return; }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/estudos/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          studentType,
          targetDate: targetDate || null,
          weeklyHours: weeklyHours ? Number(weeklyHours) : null,
        }),
      });
      if (!res.ok) throw new Error();
      const { plan } = await res.json();
      onCreated(plan);
    } catch {
      setErr("Não consegui criar o plano. Tente novamente.");
      setSaving(false);
    }
  };

  return (
    <Modal title="Novo plano de estudos" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Nome do plano">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex: ENEM 2026"
            autoFocus
            className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
          />
        </Field>

        <Field label="Tipo de estudante">
          <select
            value={studentType}
            onChange={(e) => setStudentType(e.target.value as StudentType)}
            className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
          >
            {(Object.keys(STUDENT_TYPE_LABELS) as StudentType[]).map((t) => (
              <option key={t} value={t}>{STUDENT_TYPE_LABELS[t]}</option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Data da meta (opcional)">
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
            />
          </Field>
          <Field label="Horas / semana">
            <input
              type="number"
              min={1}
              value={weeklyHours}
              onChange={(e) => setWeeklyHours(e.target.value)}
              placeholder="Ex: 18"
              className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
            />
          </Field>
        </div>

        {err && <p className="text-sm text-red-400">{err}</p>}

        <button
          onClick={submit}
          disabled={saving}
          className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Criar plano
        </button>
      </div>
    </Modal>
  );
}

function AddSubjectModal({
  planId,
  existingCount,
  onClose,
  onCreated,
}: {
  planId: string;
  existingCount: number;
  onClose: () => void;
  onCreated: (s: StudySubjectDTO) => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState(SUBJECT_COLORS[existingCount % SUBJECT_COLORS.length]);
  const [weight, setWeight] = useState(3);
  const [difficulty, setDifficulty] = useState(3);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) { setErr("Dê um nome à matéria."); return; }
    setSaving(true);
    setErr(null);
    try {
      const res = await fetch("/api/estudos/subjects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId, name: name.trim(), color, weight, difficulty }),
      });
      if (!res.ok) throw new Error();
      const { subject } = await res.json();
      onCreated(subject);
    } catch {
      setErr("Não consegui adicionar a matéria.");
      setSaving(false);
    }
  };

  return (
    <Modal title="Nova matéria" onClose={onClose}>
      <div className="space-y-4">
        <Field label="Nome da matéria">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex: Matemática"
            autoFocus
            className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
          />
        </Field>

        <Field label="Cor">
          <div className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={cn("w-7 h-7 rounded-full border-2 transition-transform", color === c ? "border-white scale-110" : "border-transparent")}
                style={{ backgroundColor: c }}
                aria-label={`Cor ${c}`}
              />
            ))}
          </div>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={`Peso: ${weight}`}>
            <input type="range" min={1} max={5} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="w-full accent-indigo-500" />
          </Field>
          <Field label={`Dificuldade: ${difficulty}`}>
            <input type="range" min={1} max={5} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} className="w-full accent-indigo-500" />
          </Field>
        </div>

        {err && <p className="text-sm text-red-400">{err}</p>}

        <button
          onClick={submit}
          disabled={saving}
          className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 py-2.5 text-sm font-semibold text-white transition-colors flex items-center justify-center gap-2"
        >
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          Adicionar
        </button>
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-zinc-400 mb-1.5">{label}</span>
      {children}
    </label>
  );
}
