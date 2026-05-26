"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  Plus,
  Repeat,
  ArrowUpRight,
  Pencil,
  Trash2,
  Pause,
  Play,
  TrendingUp,
  TrendingDown,
} from "lucide-react";
import { RecurringFormModal } from "./recurring-form-modal";

interface Recurring {
  id: string;
  type: "income" | "expense";
  amount: number;
  note: string | null;
  dayOfMonth: number;
  active: boolean;
  category: {
    id: string;
    name: string;
    emoji: string;
    color: string;
  } | null;
}

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

interface RecurringSectionProps {
  hideValues?: boolean;
  variant?: "preview" | "full";
  limit?: number;
  /**
   * Se definido, o botão "Nova" delega ao callback (parent abre o modal unificado
   * com mode=recorrente). Se omitido, mantém o comportamento legado de abrir o
   * RecurringFormModal interno deste componente.
   */
  onCreateRequest?: () => void;
  /** Mudança no valor força re-fetch (parent sinaliza que algo externo salvou). */
  refreshKey?: number;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

export function RecurringSection({
  hideValues,
  variant = "preview",
  limit = 4,
  onCreateRequest,
  refreshKey,
}: RecurringSectionProps) {
  const t = useTranslations("finance");
  const [items, setItems] = useState<Recurring[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [r, c] = await Promise.all([
        fetch("/api/recurring-transactions"),
        fetch("/api/categories"),
      ]);
      if (r.ok) {
        const data = await r.json();
        setItems(Array.isArray(data) ? data : data.recurring ?? []);
      }
      if (c.ok) {
        const data = await c.json();
        setCategories(Array.isArray(data) ? data : data.categories ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  const editing = editingId ? items.find((i) => i.id === editingId) : null;

  const visible = variant === "preview" && limit > 0
    ? items.slice(0, limit)
    : items;

  const totalExpense = items
    .filter((i) => i.type === "expense" && i.active)
    .reduce((s, i) => s + i.amount, 0);
  const totalIncome = items
    .filter((i) => i.type === "income" && i.active)
    .reduce((s, i) => s + i.amount, 0);

  const handleDelete = async (id: string) => {
    if (!confirm(t("recurring.deleteConfirm"))) return;
    const res = await fetch(`/api/recurring-transactions?id=${id}`, {
      method: "DELETE",
    });
    if (res.ok) fetchData();
  };

  const handleToggleActive = async (id: string, active: boolean) => {
    const res = await fetch("/api/recurring-transactions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, active }),
    });
    if (res.ok) fetchData();
  };

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-300">
            <Repeat size={16} />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {t("recurring.title")}
            </h3>
            <p className="text-[11px] text-zinc-500">
              {items.length === 0
                ? t("recurring.noneRegistered")
                : t("recurring.activeCount", { count: items.filter((i) => i.active).length })}
              {totalExpense > 0 && !hideValues && (
                <span className="ml-1 text-rose-400">{t("recurring.perMonthExpense", { amount: fmt(totalExpense) })}</span>
              )}
              {totalIncome > 0 && !hideValues && (
                <span className="ml-1 text-emerald-400">{t("recurring.perMonthIncome", { amount: fmt(totalIncome) })}</span>
              )}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {variant === "preview" && items.length > limit && (
            <Link
              href="/finance/recorrentes"
              className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/40 px-2 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            >
              {t("recurring.seeAll")} <ArrowUpRight size={12} />
            </Link>
          )}
          <button
            onClick={() => {
              if (onCreateRequest) {
                onCreateRequest();
              } else {
                setEditingId(null);
                setModalOpen(true);
              }
            }}
            className="flex items-center gap-1 rounded-lg bg-emerald-500 px-2.5 py-1 text-[11px] font-medium text-zinc-950 transition hover:bg-emerald-400"
          >
            <Plus size={12} /> {t("recurring.new")}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-zinc-900/40" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-800/60 bg-zinc-900/20 py-8 text-center">
          <Repeat size={20} className="text-zinc-600" />
          <p className="text-sm text-zinc-400 max-w-md">
            {t("recurring.emptyState")}
          </p>
          <button
            onClick={() => {
              if (onCreateRequest) {
                onCreateRequest();
              } else {
                setEditingId(null);
                setModalOpen(true);
              }
            }}
            className="mt-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-medium text-zinc-950 transition hover:bg-emerald-400"
          >
            {t("recurring.createFirst")}
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          {visible.map((r) => {
            const isIncome = r.type === "income";
            const Icon = isIncome ? TrendingUp : TrendingDown;
            const accent = isIncome ? "#10b981" : "#f43f5e";
            return (
              <div
                key={r.id}
                className={`group flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/30 p-3 transition hover:border-zinc-700 ${!r.active ? "opacity-50" : ""}`}
              >
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base"
                  style={{
                    background: `${r.category?.color ?? accent}15`,
                  }}
                >
                  {r.category?.emoji ?? (isIncome ? "📥" : "📤")}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm text-zinc-200">
                      {r.note || r.category?.name || t("recurring.noDescription")}
                    </span>
                    {!r.active && (
                      <span className="rounded bg-zinc-800 px-1 text-[10px] text-zinc-400">{t("recurring.paused")}</span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-500">
                    {t("recurring.everyDay", { day: r.dayOfMonth, category: r.category?.name ?? t("recurring.categoryFallback") })}
                  </p>
                </div>
                <div
                  className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums"
                  style={{ color: accent }}
                >
                  <Icon size={12} />
                  {hideValues ? "•••" : fmt(r.amount)}
                </div>
                <div className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100">
                  <button
                    onClick={() => handleToggleActive(r.id, !r.active)}
                    className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-200"
                    aria-label={r.active ? t("recurring.pauseAria") : t("recurring.reactivateAria")}
                  >
                    {r.active ? <Pause size={13} /> : <Play size={13} />}
                  </button>
                  <button
                    onClick={() => {
                      setEditingId(r.id);
                      setModalOpen(true);
                    }}
                    className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-200"
                    aria-label={t("recurring.editAria")}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    onClick={() => handleDelete(r.id)}
                    className="rounded-md p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                    aria-label={t("recurring.deleteAria")}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <RecurringFormModal
        open={modalOpen}
        initialData={
          editing
            ? {
                id: editing.id,
                type: editing.type,
                amount: editing.amount,
                note: editing.note,
                dayOfMonth: editing.dayOfMonth,
                categoryId: editing.category?.id ?? "",
                active: editing.active,
              }
            : undefined
        }
        categories={categories}
        onClose={() => {
          setModalOpen(false);
          setEditingId(null);
        }}
        onSaved={fetchData}
      />
    </div>
  );
}
