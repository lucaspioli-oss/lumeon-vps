"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { X, Save, Loader2, Scale } from "lucide-react";
import { useEscapeKey } from "@/hooks/use-escape-key";

interface AdjustBalanceModalProps {
  open: boolean;
  currentBalance: number;
  onClose: () => void;
  onSaved: (result: { delta: number; newBalance: number }) => void;
}

const fmt = (v: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(v);

export function AdjustBalanceModal({
  open,
  currentBalance,
  onClose,
  onSaved,
}: AdjustBalanceModalProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [target, setTarget] = useState<string>("");
  const [reason, setReason] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setReason("");
    setTarget(currentBalance.toFixed(2));
  }, [open, currentBalance]);

  useEscapeKey(onClose, open);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const targetNum = parseFloat(target.replace(",", "."));
  const validTarget = !isNaN(targetNum);
  const delta = validTarget ? targetNum - currentBalance : 0;
  const isPositive = delta > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validTarget) {
      setError(t("adjustBalance.errorValid"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/finance/adjust-balance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetBalance: targetNum,
          reason: reason.trim() || null,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? t("adjustBalance.errorAdjust"));
      }
      const data = await res.json();
      onSaved({ delta: data.delta ?? 0, newBalance: data.newBalance ?? targetNum });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("adjustBalance.errorUnexpected"));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative w-full max-w-md overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-amber-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
              <Scale size={16} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {t("adjustBalance.title")}
              </h2>
              <p className="text-[11px] text-zinc-500">
                {t("adjustBalance.subtitle")}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-500 hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={tc("close")}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-4">
          <div className="rounded-xl border border-zinc-800/60 bg-zinc-900/30 p-3">
            <div className="text-[11px] uppercase tracking-wider text-zinc-500">
              {t("adjustBalance.currentCalculated")}
            </div>
            <div
              className={`mt-1 text-xl font-semibold tabular-nums ${currentBalance >= 0 ? "text-emerald-300" : "text-rose-300"}`}
            >
              {fmt(currentBalance)}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("adjustBalance.correctBalance")}
            </label>
            <input
              type="number"
              step="0.01"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              autoFocus
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-base font-semibold text-zinc-100 focus:border-violet-500 focus:outline-none"
              required
            />
            {validTarget && Math.abs(delta) > 0.005 && (
              <p className="mt-1.5 text-[11px] text-zinc-500">
                {t("adjustBalance.willBeAdjusted")}{" "}
                <span
                  className={isPositive ? "text-emerald-400" : "text-rose-400"}
                >
                  {t("adjustBalance.correctedBy", { sign: isPositive ? "+" : "−", amount: fmt(Math.abs(delta)) })}
                </span>{" "}
                {t("adjustBalance.notIncomeOrExpense")}
              </p>
            )}
            {validTarget && Math.abs(delta) < 0.005 && (
              <p className="mt-1.5 text-[11px] text-emerald-300">
                {t("adjustBalance.alreadyCorrect")}
              </p>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("adjustBalance.reasonOptional")}
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={t("adjustBalance.reasonPlaceholder")}
              maxLength={500}
              className="w-full rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-sm text-zinc-200 placeholder:text-zinc-600 focus:border-violet-500 focus:outline-none"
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
              {tc("cancel")}
            </button>
            <button
              type="submit"
              disabled={saving || !validTarget}
              className="flex items-center gap-2 rounded-xl bg-violet-500 px-4 py-2 text-sm font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
            >
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              {t("adjustBalance.confirm")}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
