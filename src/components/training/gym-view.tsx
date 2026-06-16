"use client";

import { useState, useEffect, useCallback } from "react";
import { Plus, Sparkles, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { DotSpinner } from "@/components/ui/dot-spinner";

import { EmptyTrainingState } from "@/components/training/empty-training-state";
import { TrainingOnboarding } from "@/components/training/training-onboarding";
import { TrainingStatsCard } from "@/components/training/training-stats-card";
import { WorkoutTemplateCard } from "@/components/training/workout-template-card";
import { WorkoutTemplateForm } from "@/components/training/workout-template-form";
import { ActiveWorkout } from "@/components/training/active-workout";
import { WorkoutSessionSummary } from "@/components/training/workout-session-summary";
import { WeeklyScheduleBar } from "@/components/training/weekly-schedule-bar";
import { PlanDetailsCard } from "@/components/training/plan-details-card";
import { TrainingProgressCard } from "@/components/training/training-progress-card";
import { TrainingHistoryView } from "@/components/training/training-history-view";
import type { WorkoutTemplate, TrainingStats } from "@/types/training";

type ViewMode = "templates" | "onboarding" | "workout" | "summary" | "history";

interface ActiveSession {
  id: string;
  templateId?: string;
  templateName?: string;
  startedAt: string;
  exercises: Array<{
    workoutExerciseId: string;
    exerciseId: string;
    exerciseName: string;
    muscleGroup: string;
    targetSets: number;
    targetReps: string;
    targetRestSec: number;
    notes?: string | null;
    substitutions?: string[] | null;
  }>;
}

interface SummaryData {
  duration: number;
  totalSets: number;
  totalVolume: number;
  exerciseCount: number;
  xpEarned: number;
  coinsEarned: number;
  newBadges: Array<{ id: string; name: string; icon: string }>;
}

export function GymView() {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const [viewMode, setViewMode] = useState<ViewMode>("templates");
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [stats, setStats] = useState<TrainingStats | null>(null);
  const [todayLabel, setTodayLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showTemplateForm, setShowTemplateForm] = useState(false);
  const [editTemplate, setEditTemplate] = useState<WorkoutTemplate | undefined>();
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [summaryData, setSummaryData] = useState<SummaryData | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [tplRes, statsRes, scheduleRes] = await Promise.all([
        fetch("/api/training/templates"),
        fetch("/api/training/stats"),
        fetch("/api/training/plan/schedule"),
      ]);
      if (tplRes.ok) {
        const data = await tplRes.json();
        setTemplates(data.templates || []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (scheduleRes.ok) {
        const data = await scheduleRes.json();
        setTodayLabel(data.todayLabel ?? null);
      }
    } catch (err) {
      console.error("Failed to fetch training data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  // Check for active session on mount
  useEffect(() => {
    async function checkActiveSession() {
      try {
        const res = await fetch("/api/training/sessions?status=active");
        if (res.ok) {
          const data = await res.json();
          if (data.sessions?.length > 0) {
            const session = data.sessions[0];
            if (session.templateId) {
              const tplRes = await fetch(`/api/training/templates/${session.templateId}`);
              if (tplRes.ok) {
                const tplData = await tplRes.json();
                setActiveSession({
                  id: session.id,
                  templateId: session.templateId,
                  templateName: session.templateName,
                  startedAt: session.startedAt,
                  exercises: (tplData.template?.exercises || []).map((e: Record<string, unknown>) => ({
                    workoutExerciseId: e.id,
                    exerciseId: (e.exercise as Record<string, unknown>)?.id || e.exerciseId,
                    exerciseName: (e.exercise as Record<string, unknown>)?.name || t("exerciseFallback"),
                    muscleGroup: (e.exercise as Record<string, unknown>)?.muscleGroup || "",
                    targetSets: e.targetSets,
                    targetReps: e.targetReps,
                    targetRestSec: e.targetRestSec,
                    notes: e.notes,
                    substitutions: e.substitutions as string[] | null,
                  })),
                });
                setViewMode("workout");
              }
            } else {
              setActiveSession({
                id: session.id,
                startedAt: session.startedAt,
                exercises: [],
              });
              setViewMode("workout");
            }
          }
        }
      } catch {
        // ignore
      }
    }
    checkActiveSession();
    fetchData();
  }, [fetchData]);

  const handleStartWorkout = async (templateId: string) => {
    try {
      const template = templates.find(tpl => tpl.id === templateId);
      const res = await fetch("/api/training/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId,
          templateName: template?.name,
        }),
      });
      if (!res.ok) return;
      const data = await res.json();

      setActiveSession({
        id: data.session.id,
        templateId,
        templateName: template?.name,
        startedAt: data.session.startedAt,
        exercises: (template?.exercises || []).map(e => ({
          workoutExerciseId: e.id,
          exerciseId: e.exercise.id,
          exerciseName: e.exercise.name,
          muscleGroup: e.exercise.muscleGroup,
          targetSets: e.targetSets,
          targetReps: e.targetReps,
          targetRestSec: e.targetRestSec,
          notes: e.notes,
          substitutions: e.substitutions,
        })),
      });
      setViewMode("workout");
    } catch (err) {
      console.error("Failed to start workout:", err);
    }
  };

  const handleFinishWorkout = (summary: {
    xp: number;
    coins: number;
    newBadges: unknown[];
    durationSec: number;
    totalSets: number;
    totalVolume: number;
    exerciseCount: number;
  }) => {
    setSummaryData({
      duration: summary.durationSec,
      totalSets: summary.totalSets,
      totalVolume: summary.totalVolume,
      exerciseCount: summary.exerciseCount,
      xpEarned: summary.xp,
      coinsEarned: summary.coins,
      newBadges: summary.newBadges as SummaryData["newBadges"],
    });
    setActiveSession(null);
    setViewMode("summary");
  };

  const handleAbandonWorkout = () => {
    setActiveSession(null);
    setViewMode("templates");
    fetchData();
  };

  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [showDeletePlan, setShowDeletePlan] = useState(false);
  const [deletingPlan, setDeletingPlan] = useState(false);

  const handleDeleteTemplate = async (templateId: string) => {
    setDeleteConfirmId(templateId);
  };

  const confirmDeleteTemplate = async () => {
    if (!deleteConfirmId) return;
    try {
      const res = await fetch(`/api/training/templates/${deleteConfirmId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setTemplates(prev => prev.filter(t => t.id !== deleteConfirmId));
      }
    } catch (err) {
      console.error("Failed to delete template:", err);
    } finally {
      setDeleteConfirmId(null);
    }
  };

  // Onboarding view
  if (viewMode === "onboarding") {
    return (
      <div className="flex items-start justify-center pt-8 px-4">
        <TrainingOnboarding
          onComplete={() => {
            setViewMode("templates");
            fetchData();
          }}
          onCancel={() => setViewMode("templates")}
        />
      </div>
    );
  }

  // Active workout view
  if (viewMode === "workout" && activeSession) {
    return (
      <ActiveWorkout
        sessionId={activeSession.id}
        templateId={activeSession.templateId}
        templateName={activeSession.templateName}
        startedAt={activeSession.startedAt}
        exercises={activeSession.exercises}
        onFinish={handleFinishWorkout}
        onAbandon={handleAbandonWorkout}
      />
    );
  }

  // History view
  if (viewMode === "history") {
    return (
      <TrainingHistoryView
        onClose={() => {
          setViewMode("templates");
          fetchData();
        }}
      />
    );
  }

  // Summary view
  if (viewMode === "summary" && summaryData) {
    return (
      <WorkoutSessionSummary
        {...summaryData}
        onClose={() => {
          setSummaryData(null);
          setViewMode("templates");
          fetchData();
        }}
      />
    );
  }

  // Main templates view
  return (
    <div className="space-y-6">
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <DotSpinner size="md" className="text-primary-400" />
        </div>
      ) : templates.length === 0 ? (
        <EmptyTrainingState
          onCreateManual={() => {
            setEditTemplate(undefined);
            setShowTemplateForm(true);
          }}
          onGenerateAI={() => setViewMode("onboarding")}
        />
      ) : (
        <>
          {/* Weekly Schedule */}
          <WeeklyScheduleBar />

          {/* Stats */}
          {stats && (
            <TrainingStatsCard
              weekSessions={stats.weekSessions}
              weekGoal={stats.weekGoal || 4}
              currentStreak={stats.currentStreak}
              totalSessions={stats.totalSessions}
              totalVolume={stats.totalVolume}
              bestExercise={stats.bestExercise}
            />
          )}

          {/* Progress card → opens history view */}
          <TrainingProgressCard onOpenHistory={() => setViewMode("history")} />

          {/* Plan Details */}
          <PlanDetailsCard />

          {/* AI regenerate + delete plan */}
          <div className="flex gap-2">
            <button
              onClick={() => setViewMode("onboarding")}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-primary-500/30 text-primary-400 text-sm hover:bg-primary-500/10 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              {t("gym.generateNewWithAI")}
            </button>
            <button
              onClick={() => setShowDeletePlan(true)}
              className="flex items-center justify-center px-3 py-3 rounded-xl border border-dashed border-red-500/30 text-red-400 text-sm hover:bg-red-500/10 transition-colors"
              title={t("gym.deletePlanTitleAttr")}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          {/* New Template button */}
          <button
            onClick={() => {
              setEditTemplate(undefined);
              setShowTemplateForm(true);
            }}
            className="w-full flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl border border-dashed border-zinc-700 text-zinc-400 text-sm hover:bg-zinc-800/50 transition-colors"
          >
            <Plus className="w-4 h-4" />
            {t("gym.newManualTemplate")}
          </button>

          {/* Templates */}
          <div className="space-y-4">
            {templates.map(template => (
              <WorkoutTemplateCard
                key={template.id}
                template={template}
                lastSessionAt={template.lastSessionAt}
                isTodayTemplate={todayLabel != null && template.label === todayLabel}
                onStart={handleStartWorkout}
                onEdit={(id) => {
                  const tpl = templates.find(tt => tt.id === id);
                  setEditTemplate(tpl);
                  setShowTemplateForm(true);
                }}
                onDelete={handleDeleteTemplate}
                onExerciseSwapped={fetchData}
              />
            ))}
          </div>
        </>
      )}

      {/* Template Form Modal */}
      {showTemplateForm && (
        <WorkoutTemplateForm
          isOpen={showTemplateForm}
          onClose={() => {
            setShowTemplateForm(false);
            setEditTemplate(undefined);
          }}
          onSave={() => {
            setShowTemplateForm(false);
            setEditTemplate(undefined);
            fetchData();
          }}
          editTemplate={editTemplate}
        />
      )}

      {/* Delete Template Confirmation */}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface-card rounded-2xl p-6 w-full max-w-sm border border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-100 mb-2">
              {t("gym.deleteTemplateTitle")}
            </h3>
            <p className="text-sm text-zinc-400 mb-6">
              {t("gym.deleteTemplateBody", { name: templates.find(tpl => tpl.id === deleteConfirmId)?.name ?? "" })}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors"
              >
                {tCommon("cancel")}
              </button>
              <button
                onClick={confirmDeleteTemplate}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
              >
                {tCommon("delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Plan Confirmation */}
      {showDeletePlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-surface-card rounded-2xl p-6 w-full max-w-sm border border-zinc-800">
            <h3 className="text-lg font-bold text-zinc-100 mb-2">
              {t("gym.deletePlanTitle")}
            </h3>
            <p className="text-sm text-zinc-400 mb-6">
              {t("gym.deletePlanBody")}
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeletePlan(false)}
                disabled={deletingPlan}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700 transition-colors"
              >
                {tCommon("cancel")}
              </button>
              <button
                onClick={async () => {
                  setDeletingPlan(true);
                  try {
                    const res = await fetch("/api/training/plan", { method: "DELETE" });
                    if (res.ok) {
                      setShowDeletePlan(false);
                      fetchData();
                    }
                  } catch (err) {
                    console.error("Failed to delete plan:", err);
                  } finally {
                    setDeletingPlan(false);
                  }
                }}
                disabled={deletingPlan}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deletingPlan ? t("gym.deleting") : tCommon("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
