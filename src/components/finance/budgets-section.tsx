"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { Plus, Target, ArrowUpRight } from "lucide-react";
import { BudgetCard } from "./budget-card";
import { BudgetFormModal } from "./budget-form-modal";

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

interface Budget {
  id: string;
  name: string | null;
  amount: number;
  spent: number;
  remaining: number;
  percentage: number;
  status: "ok" | "warning" | "exceeded";
  category: { id: string; name: string; emoji: string; color: string } | null;
  emoji: string | null;
  startMonth: string;
  endMonth: string | null;
  period: string;
  active: boolean;
  rolloverEnabled: boolean;
}

interface BudgetsSectionProps {
  monthYear?: string;
  hideValues?: boolean;
  /** Quantos cards mostrar antes do "ver todos". 0 = todos */
  limit?: number;
  variant?: "preview" | "full";
  /** Mudança força refetch (parent sinaliza dados financeiros alterados). */
  refreshKey?: number;
}

export function BudgetsSection({
  monthYear,
  hideValues,
  limit = 3,
  variant = "preview",
  refreshKey,
}: BudgetsSectionProps) {
  const t = useTranslations("finance");
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const fetchBudgets = useCallback(async () => {
    setLoading(true);
    try {
      const url = monthYear
        ? `/api/finance/budgets?month=${monthYear}`
        : "/api/finance/budgets";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Falha ao carregar orçamentos");
      const data = await res.json();
      setBudgets(data.budgets ?? []);
    } catch (err) {
      console.error("[BudgetsSection]", err);
    } finally {
      setLoading(false);
    }
  }, [monthYear]);

  const fetchCategories = useCallback(async () => {
    try {
      const res = await fetch("/api/categories");
      if (!res.ok) return;
      const data = await res.json();
      setCategories(Array.isArray(data) ? data : data.categories ?? []);
    } catch (err) {
      console.error("[BudgetsSection] categories", err);
    }
  }, []);

  useEffect(() => {
    fetchBudgets();
    fetchCategories();
  }, [fetchBudgets, fetchCategories, refreshKey]);

  const editingBudget = editingId
    ? budgets.find((b) => b.id === editingId)
    : null;

  const handleDelete = async (id: string) => {
    if (!confirm(t("budgets.deleteConfirm"))) return;
    const res = await fetch(`/api/finance/budgets/${id}`, { method: "DELETE" });
    if (res.ok) fetchBudgets();
  };

  const visible = variant === "preview" && limit > 0
    ? budgets.slice(0, limit)
    : budgets;

  // ordena: estourados primeiro, depois warning, depois ok — chama atenção
  const sorted = [...visible].sort((a, b) => {
    const order = { exceeded: 0, warning: 1, ok: 2 };
    return order[a.status] - order[b.status];
  });

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300">
            <Target size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">{t("budgets.title")}</h3>
            <p className="text-[11px] text-zinc-500">
              {budgets.length === 0
                ? t("budgets.noneActive")
                : t("budgets.activeCount", { count: budgets.length })}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {variant === "preview" && budgets.length > limit && (
            <Link
              href="/finance/orcamentos"
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              {t("budgets.seeAll")} <ArrowUpRight size={12} />
            </Link>
          )}
          <button
            onClick={() => {
              setEditingId(null);
              setModalOpen(true);
            }}
            className="flex items-center gap-1 rounded-lg bg-violet-500 px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-violet-400"
          >
            <Plus size={12} /> {t("budgets.new")}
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
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/60 bg-zinc-900/20 py-8 text-center">
          <Target size={20} className="text-zinc-600" />
          <p className="text-sm text-zinc-400">
            {t("budgets.emptyState")}
          </p>
          <button
            onClick={() => {
              setEditingId(null);
              setModalOpen(true);
            }}
            className="mt-1 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-400"
          >
            {t("budgets.createFirst")}
          </button>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {sorted.map((b) => (
            <BudgetCard
              key={b.id}
              budget={b}
              hideValues={hideValues}
              onEdit={(id) => {
                setEditingId(id);
                setModalOpen(true);
              }}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <BudgetFormModal
        open={modalOpen}
        initialData={
          editingBudget
            ? {
                id: editingBudget.id,
                name: editingBudget.name,
                categoryId: editingBudget.category?.id ?? null,
                amount: editingBudget.amount,
                period: editingBudget.period as "monthly" | "weekly" | "yearly",
                startMonth: editingBudget.startMonth,
                endMonth: editingBudget.endMonth,
                active: editingBudget.active,
              }
            : undefined
        }
        categories={categories}
        onClose={() => {
          setModalOpen(false);
          setEditingId(null);
        }}
        onSaved={fetchBudgets}
      />
    </div>
  );
}
