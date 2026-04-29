"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Save, Loader2 } from "lucide-react";

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

export interface BudgetFormData {
  id?: string;
  categoryId: string | null;
  name: string | null;
  amount: number;
  period: "monthly" | "weekly" | "yearly";
  startMonth: string;
  endMonth: string | null;
  rolloverEnabled: boolean;
  active: boolean;
}

interface BudgetFormModalProps {
  open: boolean;
  initialData?: Partial<BudgetFormData>;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

const fallbackMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function BudgetFormModal({
  open,
  initialData,
  categories,
  onClose,
  onSaved,
}: BudgetFormModalProps) {
  const [form, setForm] = useState<BudgetFormData>({
    categoryId: null,
    name: null,
    amount: 0,
    period: "monthly",
    startMonth: fallbackMonth(),
    endMonth: null,
    rolloverEnabled: false,
    active: true,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({
      categoryId: initialData?.categoryId ?? null,
      name: initialData?.name ?? null,
      amount: initialData?.amount ?? 0,
      period: initialData?.period ?? "monthly",
      startMonth: initialData?.startMonth ?? fallbackMonth(),
      endMonth: initialData?.endMonth ?? null,
      rolloverEnabled: initialData?.rolloverEnabled ?? false,
      active: initialData?.active ?? true,
    });
  }, [open, initialData]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const isEdit = !!initialData?.id;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.amount <= 0) {
      setError("Informe um valor maior que zero");
      return;
    }
    if (!/^\d{4}-\d{2}$/.test(form.startMonth)) {
      setError("Mês de início inválido");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = isEdit
        ? `/api/finance/budgets/${initialData!.id}`
        : `/api/finance/budgets`;
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categoryId: form.categoryId,
          name: form.name?.trim() || null,
          amount: form.amount,
          period: form.period,
          startMonth: form.startMonth,
          endMonth: form.endMonth,
          rolloverEnabled: form.rolloverEnabled,
          active: form.active,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? "Falha ao salvar");
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEdit ? "Editar orçamento" : "Novo orçamento"}
          </h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Categoria
            </label>
            <select
              value={form.categoryId ?? ""}
              onChange={(e) =>
                setForm({ ...form, categoryId: e.target.value || null })
              }
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="">Todas as categorias (orçamento total)</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji} {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Nome (opcional)
            </label>
            <input
              type="text"
              value={form.name ?? ""}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value || null })
              }
              placeholder="Ex: Comida fora, Lazer fim de semana"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Valor (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.amount || ""}
                onChange={(e) =>
                  setForm({ ...form, amount: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Período
              </label>
              <select
                value={form.period}
                onChange={(e) =>
                  setForm({
                    ...form,
                    period: e.target.value as BudgetFormData["period"],
                  })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              >
                <option value="monthly">Mensal</option>
                <option value="weekly">Semanal</option>
                <option value="yearly">Anual</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Vigência inicial
              </label>
              <input
                type="month"
                value={form.startMonth}
                onChange={(e) =>
                  setForm({ ...form, startMonth: e.target.value })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Vigência final (opc.)
              </label>
              <input
                type="month"
                value={form.endMonth ?? ""}
                onChange={(e) =>
                  setForm({ ...form, endMonth: e.target.value || null })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-zinc-400">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) =>
                setForm({ ...form, active: e.target.checked })
              }
              className="h-4 w-4 rounded border-zinc-700 bg-zinc-900 text-violet-500 focus:ring-violet-500"
            />
            Ativo
          </label>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-zinc-700 bg-zinc-900/40 px-4 py-2 text-sm text-zinc-300 transition hover:border-zinc-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              {isEdit ? "Salvar" : "Criar"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
