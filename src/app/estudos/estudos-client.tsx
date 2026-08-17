"use client";

/**
 * Módulo Estudos.
 *
 * Aba "Hoje" responde a pergunta nº 1 do estudante — "o que eu estudo agora?" —
 * com a fila do ciclo (peso vs tempo da semana), cronômetro persistente, meta
 * semanal, streak e revisões espaçadas do dia. "Plano" gerencia matérias e
 * tópicos (ações touch-friendly + anotações). "Histórico" mostra progresso e
 * % de acerto. Ver docs/ESTUDOS-MODULE.md.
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
  History,
  Circle,
  CheckCircle2,
  Star,
  Sun,
  Flame,
  RotateCcw,
  ChevronRight,
  StickyNote,
  Lightbulb,
  AlertTriangle,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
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

type SubTab = "hoje" | "plano" | "historico";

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

const TOPIC_STATUS: Record<TopicStatus, { label: string; cls: string; next: TopicStatus; icon: LucideIcon }> = {
  todo: { label: "A estudar", cls: "bg-zinc-800 text-zinc-400 border-zinc-700", next: "studying", icon: Circle },
  studying: { label: "Estudando", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30", next: "done", icon: Clock },
  done: { label: "Concluído", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", next: "mastered", icon: CheckCircle2 },
  mastered: { label: "Dominado", cls: "bg-violet-500/15 text-violet-300 border-violet-500/40", next: "todo", icon: Star },
};

const CYCLE_REASON_LABELS: Record<string, string> = {
  no_study_yet: "ainda sem estudo esta semana",
  behind_target: "abaixo da fatia ideal da semana",
  on_track: "em dia — mantenha o ritmo",
};

const TOUR_KEY = "lumeon_estudos_tour_v1";

interface QueueItem {
  subjectId: string;
  name: string;
  color: string | null;
  reason: string;
}

/** Recorte de MoodleConnection que a web precisa (GET /api/moodle/connections). */
interface MoodleConnectionInfo {
  id: string;
  siteUrl: string;
  siteName: string | null;
  lastSyncStatus: string;
  lastSyncAt: string | null;
}

interface EstudosStats {
  totalSeconds: number;
  totalSessions: number;
  weekSeconds: number;
  weekSessions: number;
  streakDays: number;
  weeklyGoalHours: number | null;
  reviewsDueToday: number;
  reviewsOverdue: number;
  suggestion: QueueItem | null;
  queue: QueueItem[];
}

function daysUntil(iso: string | null): number | null {
  if (!iso) return null;
  const diff = new Date(iso).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function fmtHours(sec: number): string {
  const h = sec / 3600;
  return h >= 10 ? `${Math.round(h)}h` : `${Math.round(h * 10) / 10}h`;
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
  const [subTab, setSubTab] = useState<SubTab>("hoje");
  const [stats, setStats] = useState<EstudosStats | null>(null);
  const [snackbar, setSnackbar] = useState<string | null>(null);
  const [staleConnections, setStaleConnections] = useState<MoodleConnectionInfo[]>([]);

  const showSnackbar = useCallback((text: string) => {
    setSnackbar(text);
    window.setTimeout(() => setSnackbar((cur) => (cur === text ? null : cur)), 3500);
  }, []);

  const loadStats = useCallback(async (planId?: string | null) => {
    try {
      const res = await fetch(`/api/estudos/stats${planId ? `?planId=${planId}` : ""}`);
      if (!res.ok) return;
      setStats(await res.json());
    } catch {
      /* silencioso */
    }
  }, []);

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
  useEffect(() => { loadStats(selectedId); }, [loadStats, selectedId]);

  /**
   * Conexão com token revogado morre em silêncio: o cron de sync pula quem está
   * `invalid_token` (sync.ts), então as disciplinas param de atualizar e os
   * materiais deixam de abrir no app sem nenhum sinal. Este é o único lugar da
   * web que mostra esse estado.
   */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/moodle/connections");
        if (!res.ok) return;
        const data = await res.json();
        const list: MoodleConnectionInfo[] = data.connections ?? [];
        if (!cancelled) {
          setStaleConnections(list.filter((c) => c.lastSyncStatus === "invalid_token"));
        }
      } catch {
        /* aviso é acessório — nunca pode derrubar a aba */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const plan = useMemo(
    () => plans.find((p) => p.id === selectedId) ?? null,
    [plans, selectedId],
  );

  /* ---- mutações ---- */

  const patchTopic = useCallback(async (topicId: string, body: Partial<{ status: TopicStatus; name: string; notes: string | null }>) => {
    setPlans((prev) => prev.map((p) => ({
      ...p,
      subjects: p.subjects.map((s) => ({
        ...s,
        topics: s.topics.map((t) => t.id === topicId ? { ...t, ...body } as StudyTopicDTO : t),
      })),
    })));
    try {
      const res = await fetch(`/api/estudos/topics/${topicId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.xp > 0) {
          showSnackbar(`Tópico concluído! +${data.xp} XP · revisões agendadas 🔁`);
          loadStats(selectedId);
        }
      }
    } catch {
      /* otimista; próxima carga ressincroniza */
    }
  }, [showSnackbar, loadStats, selectedId]);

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
    loadStats(selectedId);
  }, [loadStats, selectedId]);

  const deletePlan = useCallback(async (planId: string) => {
    const remaining = plans.filter((p) => p.id !== planId);
    setPlans(remaining);
    setSelectedId((cur) => (cur === planId ? remaining[0]?.id ?? null : cur));
    try {
      const res = await fetch(`/api/estudos/plan/${planId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
    } catch {
      setError("Não consegui excluir o plano. Tente novamente.");
      loadPlans(); // ressincroniza em caso de falha
    }
  }, [plans, loadPlans]);

  const updateWeeklyGoal = useCallback(async (hours: number | null) => {
    if (!plan) return;
    setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, weeklyHours: hours } : p)));
    await fetch(`/api/estudos/plan/${plan.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weeklyHours: hours }),
    }).catch(() => {});
    loadStats(plan.id);
  }, [plan, loadStats]);

  /* ---- progresso ---- */

  const progress = useMemo(() => {
    if (!plan) return { total: 0, done: 0, pct: 0 };
    const topics = plan.subjects.flatMap((s) => s.topics);
    const done = topics.filter((t) => t.status === "done" || t.status === "mastered").length;
    return { total: topics.length, done, pct: topics.length ? Math.round((done / topics.length) * 100) : 0 };
  }, [plan]);

  const onSessionSaved = useCallback(() => {
    loadPlans();
    loadStats(selectedId);
  }, [loadPlans, loadStats, selectedId]);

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
            {stats && stats.streakDays > 1 && (
              <span className="flex items-center gap-1 text-xs font-bold text-amber-400">
                <Flame className="w-3.5 h-3.5" /> {stats.streakDays}
              </span>
            )}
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

        {staleConnections.map((conn) => (
          <MoodleReconnectNotice key={conn.id} connection={conn} />
        ))}

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
          </div>
        ) : !plan ? (
          <EmptyState onCreate={() => setShowCreate(true)} onGenerate={() => setShowWizard(true)} />
        ) : (
          <div className="space-y-5">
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

            <SubTabsBar value={subTab} onChange={setSubTab} reviewCount={stats?.reviewsDueToday ?? 0} />

            {subTab === "hoje" && (
              <HojeTab
                plan={plan}
                stats={stats}
                onSessionSaved={onSessionSaved}
                onReviewsChange={() => loadStats(selectedId)}
                onSetGoal={updateWeeklyGoal}
                onGoToPlan={() => setSubTab("plano")}
              />
            )}

            {subTab === "plano" && (
              <div className="space-y-3">
                <PlanHeader plan={plan} progress={progress} onDelete={() => deletePlan(plan.id)} />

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
                    onPatchTopic={patchTopic}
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

            {subTab === "historico" && (
              <StudyHistory key={plan.id} planId={plan.id} />
            )}
          </div>
        )}
      </div>

      {snackbar && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-zinc-900 border border-indigo-500/40 shadow-[0_0_25px_-5px_rgba(99,102,241,0.5)] px-4 py-2.5 text-sm font-medium text-zinc-100 whitespace-nowrap">
          {snackbar}
        </div>
      )}

      {showCreate && (
        <CreatePlanModal
          onClose={() => setShowCreate(false)}
          onCreated={(p) => {
            setPlans((prev) => [p, ...prev]);
            setSelectedId(p.id);
            setShowCreate(false);
            setSubTab("plano");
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
            setSubTab("hoje");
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

/**
 * Aviso de conexão Moodle expirada.
 *
 * Sem botão de ação de propósito: o vínculo é feito pelo SSO launch do Moodle
 * Mobile (custom URL scheme), que só existe no app — um "Reconectar" aqui não
 * teria para onde levar. O texto diz onde resolver.
 */
function MoodleReconnectNotice({ connection }: { connection: MoodleConnectionInfo }) {
  const site =
    connection.siteName ||
    (() => {
      try {
        return new URL(connection.siteUrl).hostname;
      } catch {
        return "Moodle";
      }
    })();

  const desde = connection.lastSyncAt
    ? new Date(connection.lastSyncAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
    : null;

  return (
    <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/[0.06] p-4 shadow-[0_0_25px_-8px_rgba(245,158,11,0.4)]">
      <div className="flex items-start gap-3">
        <span className="grid place-items-center w-9 h-9 flex-shrink-0 rounded-xl bg-amber-500/15 border border-amber-500/30">
          <AlertTriangle className="w-5 h-5 text-amber-400" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-200">
            Sua conexão com o {site} expirou
          </p>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            As disciplinas pararam de sincronizar
            {desde ? ` em ${desde}` : ""} e os materiais não abrem até você reconectar.
            Isso se resolve pelo app, refazendo a conexão com o Moodle.
          </p>
        </div>
      </div>
    </div>
  );
}

const SUB_TABS: { id: SubTab; label: string; icon: typeof ListTodo }[] = [
  { id: "hoje", label: "Hoje", icon: Sun },
  { id: "plano", label: "Plano", icon: ListTodo },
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
            {tab.id === "hoje" && reviewCount > 0 && (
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
/*  Aba HOJE — o que estudar agora, meta, revisões                     */
/* ------------------------------------------------------------------ */

function HojeTab({
  plan,
  stats,
  onSessionSaved,
  onReviewsChange,
  onSetGoal,
  onGoToPlan,
}: {
  plan: StudyPlanDTO;
  stats: EstudosStats | null;
  onSessionSaved: () => void;
  onReviewsChange: () => void;
  onSetGoal: (hours: number | null) => void;
  onGoToPlan: () => void;
}) {
  const [reviewsKey, setReviewsKey] = useState(0);

  if (plan.subjects.length === 0) {
    return (
      <div className="text-center py-12">
        <BookOpen className="w-10 h-10 text-indigo-400/60 mx-auto mb-3" />
        <p className="text-zinc-300 font-medium">Seu plano ainda não tem matérias</p>
        <p className="text-sm text-zinc-500 mt-1 mb-4">Adicione matérias para o ciclo de estudos funcionar.</p>
        <button
          onClick={onGoToPlan}
          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 px-4 py-2 text-sm font-semibold text-white transition-colors"
        >
          Montar plano <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <TourBanner />

      <StudyNowCard stats={stats} />

      <StudySessionRecorder
        plan={plan}
        suggestedSubjectId={stats?.suggestion?.subjectId ?? null}
        onSaved={() => {
          onSessionSaved();
          setReviewsKey((k) => k + 1); // recarrega a lista (sessão pode completar revisão)
        }}
      />

      <WeeklyGoalCard plan={plan} stats={stats} onSetGoal={onSetGoal} />

      <div>
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-zinc-200 mb-3">
          <RotateCcw className="w-4 h-4 text-indigo-400" /> Revisões de hoje
        </h3>
        <StudyReviews key={reviewsKey} onChange={onReviewsChange} />
      </div>
    </div>
  );
}

function TourBanner() {
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    try {
      setDismissed(localStorage.getItem(TOUR_KEY) === "1");
    } catch {
      /* mantém escondido */
    }
  }, []);

  if (dismissed) return null;

  return (
    <div className="relative rounded-2xl bg-gradient-to-br from-indigo-500/10 to-violet-500/5 border border-indigo-500/25 p-4">
      <button
        onClick={() => {
          setDismissed(true);
          try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* ok */ }
        }}
        className="absolute top-3 right-3 text-zinc-500 hover:text-zinc-300"
        aria-label="Fechar"
      >
        <X className="w-4 h-4" />
      </button>
      <p className="flex items-center gap-1.5 text-sm font-semibold text-indigo-200 mb-2">
        <Lightbulb className="w-4 h-4" /> Como funciona
      </p>
      <ol className="space-y-1.5 text-xs text-zinc-300">
        <li><span className="font-bold text-indigo-300">1.</span> O app sugere a próxima matéria do seu ciclo — é só dar play no cronômetro.</li>
        <li><span className="font-bold text-indigo-300">2.</span> Selecione o tópico estudado: as revisões (1·7·30·90 dias) são agendadas sozinhas.</li>
        <li><span className="font-bold text-indigo-300">3.</span> Volte todo dia e resolva as revisões — é isso que fixa o conteúdo de verdade.</li>
      </ol>
    </div>
  );
}

function StudyNowCard({ stats }: { stats: EstudosStats | null }) {
  if (!stats?.suggestion) return null;
  const s = stats.suggestion;
  const next = stats.queue.filter((q) => q.subjectId !== s.subjectId).slice(0, 2);

  return (
    <div className="rounded-2xl bg-surface-card border border-indigo-500/30 p-4 shadow-[0_0_25px_-8px_rgba(99,102,241,0.4)]">
      <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-300/90 mb-2">
        Agora no ciclo
      </p>
      <div className="flex items-center gap-2.5">
        <span className="w-3.5 h-3.5 rounded-full flex-shrink-0" style={{ backgroundColor: s.color ?? "#8B5CF6" }} />
        <span className="text-xl font-bold text-zinc-100">{s.name}</span>
      </div>
      <p className="text-xs text-zinc-500 mt-1">{CYCLE_REASON_LABELS[s.reason] ?? ""}</p>
      {next.length > 0 && (
        <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
          <span>Depois:</span>
          {next.map((q) => (
            <span key={q.subjectId} className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900/60 border border-zinc-800 px-2 py-0.5 text-zinc-400">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: q.color ?? "#8B5CF6" }} />
              {q.name}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function WeeklyGoalCard({
  plan,
  stats,
  onSetGoal,
}: {
  plan: StudyPlanDTO;
  stats: EstudosStats | null;
  onSetGoal: (hours: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [hoursInput, setHoursInput] = useState(String(plan.weeklyHours ?? 10));

  const weekSec = stats?.weekSeconds ?? 0;
  const goalHours = plan.weeklyHours;
  const pct = goalHours ? Math.min(100, Math.round((weekSec / (goalHours * 3600)) * 100)) : 0;

  return (
    <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-zinc-200">
          <Target className="w-4 h-4 text-indigo-400" /> Meta da semana
        </p>
        <div className="flex items-center gap-3">
          {stats && stats.streakDays > 0 && (
            <span className="flex items-center gap-1 text-xs font-bold text-amber-400">
              <Flame className="w-3.5 h-3.5" /> {stats.streakDays} {stats.streakDays === 1 ? "dia" : "dias"}
            </span>
          )}
          <button
            onClick={() => setEditing(true)}
            className="text-[11px] font-medium text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {goalHours ? "Editar" : "Definir meta"}
          </button>
        </div>
      </div>

      {editing ? (
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={1}
            max={100}
            value={hoursInput}
            onChange={(e) => setHoursInput(e.target.value)}
            autoFocus
            className="w-20 bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-1.5 text-sm text-zinc-200 focus:outline-none focus:border-indigo-500/50"
          />
          <span className="text-sm text-zinc-400">horas / semana</span>
          <button
            onClick={() => {
              const h = Number(hoursInput);
              onSetGoal(h > 0 ? h : null);
              setEditing(false);
            }}
            className="ml-auto rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/25 px-3 py-1.5 text-sm font-medium transition-colors"
          >
            Salvar
          </button>
        </div>
      ) : goalHours ? (
        <>
          <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
            <span>
              <span className="font-semibold text-zinc-200">{fmtHours(weekSec)}</span> de {goalHours}h
            </span>
            <span className={cn("font-semibold", pct >= 100 ? "text-emerald-400" : "text-indigo-300")}>
              {pct >= 100 ? "Meta batida! 🎯" : `${pct}%`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
            <div
              className={cn(
                "h-full transition-all",
                pct >= 100 ? "bg-gradient-to-r from-emerald-500 to-emerald-400" : "bg-gradient-to-r from-indigo-500 to-violet-400",
              )}
              style={{ width: `${pct}%` }}
            />
          </div>
        </>
      ) : (
        <p className="text-xs text-zinc-500">
          Defina quantas horas quer estudar por semana e acompanhe a barra encher.
        </p>
      )}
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
        Deixe a IA montar um plano completo a partir do seu objetivo — você revisa tudo antes de salvar — ou crie o seu do zero.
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

function PlanHeader({ plan, progress, onDelete }: { plan: StudyPlanDTO; progress: { total: number; done: number; pct: number }; onDelete: () => void }) {
  const days = daysUntil(plan.targetDate);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="rounded-2xl bg-surface-card border border-zinc-800 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-zinc-100">{plan.title}</h2>
          <span className="inline-block mt-1 text-xs font-medium text-indigo-300 bg-indigo-500/10 border border-indigo-500/25 rounded-full px-2 py-0.5">
            {STUDENT_TYPE_LABELS[plan.studentType]}
          </span>
        </div>
        {confirming ? (
          <div className="flex items-center gap-2 flex-shrink-0">
            <span className="text-xs text-zinc-400">Excluir plano?</span>
            <button
              onClick={onDelete}
              className="text-xs font-semibold text-red-400 hover:text-red-300 transition-colors"
            >
              Sim
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="text-xs font-medium text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              Não
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirming(true)}
            className="text-zinc-600 hover:text-red-400 transition-colors flex-shrink-0"
            aria-label="Excluir plano"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {plan.strategy && (
        <div className="mt-3 rounded-xl bg-indigo-500/5 border border-indigo-500/20 px-3 py-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-300 mb-1">Estratégia</p>
          <p className="text-xs text-zinc-300 leading-relaxed">{plan.strategy}</p>
        </div>
      )}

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
  onPatchTopic,
  onDeleteTopic,
  onDeleteSubject,
}: {
  subject: StudySubjectDTO;
  onAddTopic: (subjectId: string, name: string) => void;
  onPatchTopic: (topicId: string, body: Partial<{ status: TopicStatus; name: string; notes: string | null }>) => void;
  onDeleteTopic: (topicId: string) => void;
  onDeleteSubject: () => void;
}) {
  const [newTopic, setNewTopic] = useState("");
  const [activeTopic, setActiveTopic] = useState<StudyTopicDTO | null>(null);
  const [notesTopic, setNotesTopic] = useState<StudyTopicDTO | null>(null);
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
          <span className="text-[11px] text-zinc-500" title="Peso no ciclo / Dificuldade">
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
          const StatusIcon = st.icon;
          return (
            <button
              key={topic.id}
              onClick={() => setActiveTopic(topic)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition hover:brightness-125",
                st.cls,
              )}
            >
              <StatusIcon className="w-3.5 h-3.5 opacity-90 flex-shrink-0" />
              <span>{topic.name}</span>
              {topic.notes && <StickyNote className="w-3 h-3 opacity-60" />}
            </button>
          );
        })}
      </div>
      {subject.topics.length > 0 && (
        <p className="mt-2 text-[11px] text-zinc-600">
          Toque num tópico para mudar o status, anotar ou remover.
        </p>
      )}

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

      {activeTopic && (
        <TopicActionModal
          topic={activeTopic}
          onClose={() => setActiveTopic(null)}
          onSetStatus={(status) => {
            onPatchTopic(activeTopic.id, { status });
            setActiveTopic(null);
          }}
          onNotes={() => {
            setNotesTopic(activeTopic);
            setActiveTopic(null);
          }}
          onDelete={() => {
            onDeleteTopic(activeTopic.id);
            setActiveTopic(null);
          }}
        />
      )}

      {notesTopic && (
        <TopicNotesModal
          topic={notesTopic}
          onClose={() => setNotesTopic(null)}
          onSave={(notes) => {
            onPatchTopic(notesTopic.id, { notes });
            setNotesTopic(null);
          }}
        />
      )}
    </div>
  );
}

/** Menu de ações do tópico — substitui hover (não existe em touch). */
function TopicActionModal({
  topic,
  onClose,
  onSetStatus,
  onNotes,
  onDelete,
}: {
  topic: StudyTopicDTO;
  onClose: () => void;
  onSetStatus: (s: TopicStatus) => void;
  onNotes: () => void;
  onDelete: () => void;
}) {
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const current = TOPIC_STATUS[topic.status];

  return (
    <Modal title={topic.name} onClose={onClose}>
      <div className="space-y-4">
        <div>
          <span className="block text-xs font-medium text-zinc-400 mb-2">Status</span>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(TOPIC_STATUS) as TopicStatus[]).map((s) => {
              const st = TOPIC_STATUS[s];
              const StatusIcon = st.icon;
              return (
                <button
                  key={s}
                  onClick={() => onSetStatus(s)}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors text-left",
                    topic.status === s
                      ? "bg-indigo-500/15 text-indigo-200 border-indigo-500/40"
                      : "bg-zinc-900/40 text-zinc-300 border-zinc-800 hover:border-zinc-700",
                  )}
                >
                  <StatusIcon className="w-4 h-4 opacity-90" /> {st.label}
                </button>
              );
            })}
          </div>
          {(topic.status === "todo" || topic.status === "studying") && (
            <p className="mt-2 text-[11px] text-zinc-500">
              Concluir um tópico dá XP e agenda as revisões espaçadas dele. Atual: {current.label}.
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1 border-t border-zinc-800">
          <button
            onClick={onNotes}
            className="flex items-center gap-1.5 text-sm font-medium text-zinc-300 hover:text-indigo-300 px-2 py-2 transition-colors"
          >
            <StickyNote className="w-4 h-4" /> Anotações
          </button>
          {confirmingDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Excluir?</span>
              <button onClick={onDelete} className="text-sm font-semibold text-red-400 hover:text-red-300">
                Sim
              </button>
              <button onClick={() => setConfirmingDelete(false)} className="text-sm text-zinc-400 hover:text-zinc-200">
                Não
              </button>
            </div>
          ) : (
            <button
              onClick={() => setConfirmingDelete(true)}
              className="flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-red-400 px-2 py-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" /> Excluir
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}

function TopicNotesModal({
  topic,
  onClose,
  onSave,
}: {
  topic: StudyTopicDTO;
  onClose: () => void;
  onSave: (notes: string | null) => void;
}) {
  const [text, setText] = useState(topic.notes ?? "");

  return (
    <Modal title={`Anotações — ${topic.name}`} onClose={onClose}>
      <div className="space-y-4">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          autoFocus
          placeholder="Fórmulas, resumos, pegadinhas… aparecem na hora de revisar."
          className="w-full bg-zinc-900/60 border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50 resize-none"
        />
        <button
          onClick={() => onSave(text.trim() ? text.trim() : null)}
          className="w-full rounded-xl bg-indigo-500 hover:bg-indigo-400 py-2.5 text-sm font-semibold text-white transition-colors"
        >
          Salvar anotações
        </button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/*  Modais                                                             */
/* ------------------------------------------------------------------ */

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div
        className="w-full sm:max-w-md bg-surface-card border border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-zinc-100 truncate pr-3">{title}</h3>
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-300 flex-shrink-0" aria-label="Fechar">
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
          <Field label={`Peso no ciclo: ${weight}`}>
            <input type="range" min={1} max={5} value={weight} onChange={(e) => setWeight(Number(e.target.value))} className="w-full accent-indigo-500" />
            <span className="block mt-1 text-[10px] text-zinc-600">Peso maior = mais tempo sugerido por semana</span>
          </Field>
          <Field label={`Dificuldade: ${difficulty}`}>
            <input type="range" min={1} max={5} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} className="w-full accent-indigo-500" />
            <span className="block mt-1 text-[10px] text-zinc-600">Como você sente essa matéria hoje</span>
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
