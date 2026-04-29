"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Save, Loader2 } from "lucide-react";

export type GoalType = "savings" | "debt_payoff" | "purchase" | "emergency_fund" | "other";

export interface GoalFormData {
  id?: string;
  title: string;
  description: string | null;
  emoji: string;
  type: GoalType;
  targetAmount: number;
  currentAmount: number;
  targetDate: string | null;
  startDate: string;
  color: string;
}

interface GoalFormModalProps {
  open: boolean;
  initialData?: Partial<GoalFormData>;
  onClose: () => void;
  onSaved: () => void;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const typeLabels: Record<GoalType, string> = {
  savings: "Poupança",
  debt_payoff: "Quitar dívida",
  purchase: "Comprar algo",
  emergency_fund: "Reserva de emergência",
  other: "Outro",
};

const typeEmojis: Record<GoalType, string> = {
  savings: "💰",
  debt_payoff: "🔓",
  purchase: "🛒",
  emergency_fund: "🛡️",
  other: "🎯",
};

export function GoalFormModal({ open, initialData, onClose, onSaved }: GoalFormModalProps) {
  const [form, setForm] = useState<GoalFormData>({
    title: "",
    description: null,
    emoji: "🎯",
    type: "savings",
    targetAmount: 0,
    currentAmount: 0,
    targetDate: null,
    startDate: today(),
    color: "#8B5CF6",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setForm({
      title: initialData?.title ?? "",
      description: initialData?.description ?? null,
      emoji: initialData?.emoji ?? "🎯",
      type: initialData?.type ?? "savings",
      targetAmount: initialData?.targetAmount ?? 0,
      currentAmount: initialData?.currentAmount ?? 0,
      targetDate: initialData?.targetDate ?? null,
      startDate: initialData?.startDate ?? today(),
      color: initialData?.color ?? "#8B5CF6",
    });
  }, [open, initialData]);

  if (!open) return null;
  if (typeof document === "undefined") return null;
  const isEdit = !!initialData?.id;

  const handleTypeChange = (type: GoalType) => {
    setForm((prev) => ({
      ...prev,
      type,
      // Atualiza emoji só se ainda for o default ou o do tipo anterior
      emoji:
        prev.emoji === "🎯" || Object.values(typeEmojis).includes(prev.emoji)
          ? typeEmojis[type]
          : prev.emoji,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Dê um nome para sua meta");
      return;
    }
    if (form.targetAmount <= 0) {
      setError("Valor alvo deve ser positivo");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const url = isEdit
        ? `/api/finance/goals/${initialData!.id}`
        : `/api/finance/goals`;
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: form.title.trim(),
          description: form.description?.trim() || null,
          emoji: form.emoji,
          type: form.type,
          targetAmount: form.targetAmount,
          currentAmount: form.currentAmount,
          targetDate: form.targetDate,
          startDate: form.startDate,
          color: form.color,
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
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-cyan-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEdit ? "Editar meta" : "Nova meta financeira"}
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
            <label className="mb-1 block text-xs font-medium text-zinc-400">Nome</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Ex: Viagem para o Japão"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              required
              maxLength={120}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">Tipo</label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(Object.keys(typeLabels) as GoalType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  onClick={() => handleTypeChange(t)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] transition ${
                    form.type === t
                      ? "border-violet-500 bg-violet-500/10 text-violet-200"
                      : "border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
                  }`}
                >
                  <span>{typeEmojis[t]}</span>
                  {typeLabels[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Valor alvo (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.targetAmount || ""}
                onChange={(e) =>
                  setForm({ ...form, targetAmount: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                Já guardado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={form.currentAmount || ""}
                onChange={(e) =>
                  setForm({ ...form, currentAmount: parseFloat(e.target.value) || 0 })
                }
                className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Data alvo (opcional)
            </label>
            <input
              type="date"
              value={form.targetDate ?? ""}
              onChange={(e) =>
                setForm({ ...form, targetDate: e.target.value || null })
              }
              min={form.startDate}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              Descrição (opcional)
            </label>
            <textarea
              value={form.description ?? ""}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value || null })
              }
              placeholder="Por que essa meta importa pra você?"
              rows={2}
              className="w-full resize-none rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
              maxLength={500}
            />
          </div>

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
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {isEdit ? "Salvar" : "Criar meta"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
