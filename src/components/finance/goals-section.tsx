"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Plus, Trophy, ArrowUpRight } from "lucide-react";
import { GoalCard } from "./goal-card";
import { GoalFormModal } from "./goal-form-modal";
import { GoalContributionModal } from "./goal-contribution-modal";

interface Goal {
  id: string;
  title: string;
  description: string | null;
  emoji: string;
  type: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  startDate: string;
  status: string;
  color: string;
  progress: number;
  remaining: number;
  projection?: {
    isOnTrack: boolean | null;
    monthlyContributionNeeded: number | null;
    monthlyContributionPace: number | null;
    projectedDate: string | null;
  };
}

interface GoalsSectionProps {
  hideValues?: boolean;
  limit?: number;
  variant?: "preview" | "full";
  /** Filtra status. Padrão = active. "all" = active+completed misturados */
  status?: "active" | "all";
  /** Mudança força refetch (parent sinaliza dados financeiros alterados). */
  refreshKey?: number;
}

export function GoalsSection({
  hideValues,
  limit = 3,
  variant = "preview",
  status = "active",
  refreshKey,
}: GoalsSectionProps) {
  const t = useTranslations("finance");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [contributingId, setContributingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const fetchGoals = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/finance/goals?status=${status}`);
      if (!res.ok) throw new Error("Falha ao carregar");
      const data = await res.json();
      setGoals(data.goals ?? []);
    } catch (err) {
      console.error("[GoalsSection]", err);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals, refreshKey]);

  const editingGoal = editingId ? goals.find((g) => g.id === editingId) : null;
  const contributingGoal = contributingId
    ? goals.find((g) => g.id === contributingId)
    : null;

  const handleDelete = async (id: string) => {
    if (!confirm(t("goals.deleteConfirm"))) return;
    const res = await fetch(`/api/finance/goals/${id}`, { method: "DELETE" });
    if (res.ok) fetchGoals();
  };

  const visible = variant === "preview" && limit > 0
    ? goals.slice(0, limit)
    : goals;

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/10 text-cyan-300">
            <Trophy size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{t("goals.title")}</h3>
            <p className="text-[11px] text-zinc-500">
              {goals.length === 0
                ? t("goals.noneActive")
                : t("goals.count", { count: goals.length })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {variant === "preview" && goals.length > limit && (
            <Link
              href="/finance/metas"
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              {t("goals.seeAll")} <ArrowUpRight size={12} />
            </Link>
          )}
          <button
            onClick={() => {
              setEditingId(null);
              setFormOpen(true);
            }}
            className="flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1 text-[11px] font-medium text-zinc-950 transition hover:bg-cyan-400"
          >
            <Plus size={12} /> {t("goals.new")}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-zinc-800/50 bg-zinc-900/30"
            />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/60 bg-zinc-900/20 py-8 text-center">
          <Trophy size={20} className="text-zinc-600" />
          <p className="text-sm text-zinc-400">
            {t("goals.emptyState")}
          </p>
          <button
            onClick={() => {
              setEditingId(null);
              setFormOpen(true);
            }}
            className="mt-1 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-cyan-400"
          >
            {t("goals.createFirst")}
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              hideValues={hideValues}
              onContribute={(id) => setContributingId(id)}
              onEdit={(id) => {
                setEditingId(id);
                setFormOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-200 backdrop-blur">
          {toast}
        </div>
      )}

      <GoalFormModal
        open={formOpen}
        initialData={
          editingGoal
            ? {
                id: editingGoal.id,
                title: editingGoal.title,
                description: editingGoal.description,
                emoji: editingGoal.emoji,
                type: editingGoal.type as "savings" | "debt_payoff" | "purchase" | "emergency_fund" | "other",
                targetAmount: editingGoal.targetAmount,
                currentAmount: editingGoal.currentAmount,
                targetDate: editingGoal.targetDate,
                startDate: editingGoal.startDate,
                color: editingGoal.color,
              }
            : undefined
        }
        onClose={() => {
          setFormOpen(false);
          setEditingId(null);
        }}
        onSaved={fetchGoals}
      />

      <GoalContributionModal
        open={!!contributingId}
        goalId={contributingId}
        goalTitle={contributingGoal?.title}
        onClose={() => setContributingId(null)}
        onChanged={fetchGoals}
        onSaved={(result) => {
          fetchGoals();
          if (result.completed) {
            setToast(t("goals.completedToast", { xp: result.xp, coins: result.coins }));
          } else if (result.milestonesReached.length > 0) {
            setToast(
              t("goals.milestoneToast", { milestone: result.milestonesReached[0], xp: result.xp }),
            );
          } else {
            setToast(t("goals.xpCoinsToast", { xp: result.xp, coins: result.coins }));
          }
          setTimeout(() => setToast(null), 3500);
        }}
      />
    </div>
  );
}
