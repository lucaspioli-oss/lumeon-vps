"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { X, ArrowRight } from "lucide-react";

interface BankAccountLite {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
  balance: number;
  isDefault: boolean;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

function getToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatBRL(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function TransferForm({ isOpen, onClose, onSuccess }: Props) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [accounts, setAccounts] = useState<BankAccountLite[]>([]);
  const [fromId, setFromId] = useState("");
  const [toId, setToId] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(getToday());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    fetch("/api/finance/bank-accounts")
      .then((r) => r.json())
      .then((d) => {
        const accs: BankAccountLite[] = d.accounts || [];
        setAccounts(accs);
        const def = accs.find((a) => a.isDefault) || accs[0];
        if (def) setFromId(def.id);
        const other = accs.find((a) => a.id !== def?.id);
        if (other) setToId(other.id);
      })
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!fromId) return setError(t("transfer.errorFrom"));
    if (!toId) return setError(t("transfer.errorTo"));
    if (fromId === toId) return setError(t("transfer.errorSame"));
    const amt = parseFloat(amount.replace(",", "."));
    if (!amt || amt <= 0) return setError(t("transfer.errorAmount"));

    setSaving(true);
    const r = await fetch("/api/finance/transfer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fromAccountId: fromId,
        toAccountId: toId,
        amount: amt,
        note: note || null,
        date,
      }),
    });
    setSaving(false);

    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setError(err.error || t("transfer.errorTransfer"));
      return;
    }
    setAmount("");
    setNote("");
    onSuccess();
    onClose();
  }

  const fromAcc = accounts.find((a) => a.id === fromId);
  const toAcc = accounts.find((a) => a.id === toId);
  const canTransfer = accounts.length >= 2;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/50 backdrop-blur-sm p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-2xl border border-zinc-800 bg-zinc-950 p-6 sm:rounded-2xl"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-xl font-bold text-zinc-100">{t("transfer.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X size={18} />
          </button>
        </div>

        {!canTransfer ? (
          <div className="rounded-xl border border-amber-900/40 bg-amber-950/20 p-4 text-sm text-amber-200">
            {t("transfer.needTwoAccounts")}{" "}
            <a href="/finance/contas" className="underline">
              {t("transfer.createAccount")}
            </a>
          </div>
        ) : (
          <div className="space-y-4">
            {/* From / To visual */}
            <div className="grid grid-cols-[1fr,auto,1fr] items-center gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transfer.from")}</label>
                <select
                  value={fromId}
                  onChange={(e) => setFromId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === toId}>
                      {a.emoji || "💰"} {a.name}
                    </option>
                  ))}
                </select>
                {fromAcc && (
                  <div className="mt-1 text-[11px] text-zinc-500">
                    {t("transfer.balance", { amount: formatBRL(fromAcc.balance) })}
                  </div>
                )}
              </div>
              <ArrowRight className="mt-5 h-4 w-4 text-zinc-600" />
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transfer.to")}</label>
                <select
                  value={toId}
                  onChange={(e) => setToId(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id} disabled={a.id === fromId}>
                      {a.emoji || "💰"} {a.name}
                    </option>
                  ))}
                </select>
                {toAcc && (
                  <div className="mt-1 text-[11px] text-zinc-500">
                    {t("transfer.balance", { amount: formatBRL(toAcc.balance) })}
                  </div>
                )}
              </div>
            </div>

            {/* Valor */}
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transfer.amount")}</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500">R$</span>
                <input
                  type="number"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 pl-10 text-sm text-zinc-100 outline-none focus:border-violet-500"
                  required
                />
              </div>
            </div>

            {/* Data */}
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transfer.date")}</label>
              <input
                type="date"
                value={date}
                max={getToday()}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
              />
            </div>

            {/* Nota */}
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transfer.descriptionOptional")}</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                maxLength={500}
                placeholder={t("transfer.descriptionPlaceholder")}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
              />
            </div>

            {error && (
              <div className="rounded-lg border border-rose-900/50 bg-rose-950/30 p-2 text-xs text-rose-300">
                {error}
              </div>
            )}
          </div>
        )}

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            {tc("cancel")}
          </button>
          {canTransfer && (
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-violet-600 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              {saving ? t("transfer.transferring") : t("transfer.transfer")}
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
