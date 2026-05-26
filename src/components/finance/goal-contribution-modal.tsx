"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { X, Loader2, Plus, Trash2 } from "lucide-react";
import { useEscapeKey } from "@/hooks/use-escape-key";

interface GoalContributionModalProps {
  open: boolean;
  goalId: string | null;
  goalTitle?: string;
  onClose: () => void;
  onSaved: (result: { completed: boolean; xp: number; coins: number; milestonesReached: number[] }) => void;
  /** Notifica o pai que o histórico mudou (aporte excluído) para recarregar a meta. */
  onChanged?: () => void;
}

interface Contribution {
  id: string;
  amount: number;
  date: string;
  note: string | null;
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const fmtBRL = (v: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v);
const fmtDate = (d: string) => {
  const [, m, day] = d.split("-");
  return `${day}/${m}`;
};

export function GoalContributionModal({
  open,
  goalId,
  goalTitle,
  onClose,
  onSaved,
  onChanged,
}: GoalContributionModalProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [amount, setAmount] = useState<string>("");
  const [date, setDate] = useState<string>(today());
  const [note, setNote] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [contributions, setContributions] = useState<Contribution[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !goalId) return;
    setAmount("");
    setDate(today());
    setNote("");
    setError(null);
    fetch(`/api/finance/goals/${goalId}/contributions`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setContributions(d?.contributions ?? []))
      .catch(() => {});
  }, [open, goalId]);

  useEscapeKey(onClose, open);

  if (!open || !goalId) return null;
  if (typeof document === "undefined") return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(amount.replace(",", "."));
    if (!parsed || parsed <= 0) {
      setError(t("goalContribution.errorPositive"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/finance/goals/${goalId}/contributions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: parsed,
          date,
          note: note.trim() || null,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? t("goalContribution.errorSave"));
      }
      const data = await res.json();
      onSaved({
        completed: !!data.completed,
        xp: data.xp ?? 0,
        coins: data.coins ?? 0,
        milestonesReached: data.milestonesReached ?? [],
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("goalContribution.errorUnexpected"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (contribId: string) => {
    if (!confirm(t("goalContribution.deleteConfirm"))) return;
    setDeletingId(contribId);
    try {
      const res = await fetch(
        `/api/finance/goals/${goalId}/contributions/${contribId}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        setContributions((prev) => prev.filter((c) => c.id !== contribId));
        onChanged?.();
      }
    } catch {
      /* silent */
    } finally {
      setDeletingId(null);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-100">{t("goalContribution.title")}</h2>
            {goalTitle && (
              <p className="text-[11px] text-zinc-500">{goalTitle}</p>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={tc("close")}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("goalContribution.amount")}</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              autoFocus
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-base font-semibold text-zinc-200 focus:border-violet-500 focus:outline-none"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("goalContribution.date")}</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              max={today()}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("goalContribution.noteOptional")}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={300}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={saving}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
            {t("goalContribution.add")}
          </button>
        </form>

        {contributions.length > 0 && (
          <div className="border-t border-zinc-800/70 p-4">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              {t("goalContribution.previousContributions")}
            </p>
            <div className="max-h-40 space-y-1 overflow-y-auto">
              {contributions.map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-zinc-900/50"
                >
                  <span className="text-sm tabular-nums text-zinc-300">{fmtBRL(c.amount)}</span>
                  <span className="flex items-center gap-2 text-xs text-zinc-500">
                    {fmtDate(c.date)}
                    <button
                      onClick={() => handleDelete(c.id)}
                      disabled={deletingId === c.id}
                      className="rounded p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400 disabled:opacity-50"
                      aria-label={t("goalContribution.deleteAria")}
                    >
                      {deletingId === c.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Trash2 size={13} />
                      )}
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
