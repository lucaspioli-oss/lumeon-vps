"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { X, Trash2 } from "lucide-react";
import { useEscapeKey } from "@/hooks/use-escape-key";

interface Tx {
  id: string;
  type: "income" | "expense" | "transfer";
  amount: number;
  date: string;
  note: string | null;
  category?: { id: string; name: string; emoji: string | null; color: string } | null;
  bankAccount?: { id: string; name: string; emoji: string | null; color: string } | null;
  toBankAccount?: { id: string; name: string; emoji: string | null; color: string } | null;
}

interface BankAccountLite {
  id: string;
  name: string;
  emoji: string | null;
  color: string;
}

interface CategoryLite {
  id: string;
  name: string;
  emoji: string;
  color: string;
}

interface Props {
  transaction: Tx;
  onClose: () => void;
  onSaved: () => void;
  onDeleted?: () => void;
}

export function TransactionEditModal({ transaction, onClose, onSaved, onDeleted }: Props) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const isTransfer = transaction.type === "transfer";

  const [amount, setAmount] = useState(String(transaction.amount));
  const [note, setNote] = useState(transaction.note ?? "");
  const [date, setDate] = useState(transaction.date);
  const [categoryId, setCategoryId] = useState(transaction.category?.id ?? "");
  const [bankAccountId, setBankAccountId] = useState(transaction.bankAccount?.id ?? "");
  const [toBankAccountId, setToBankAccountId] = useState(transaction.toBankAccount?.id ?? "");

  const [categories, setCategories] = useState<CategoryLite[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountLite[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((d) => setCategories(Array.isArray(d) ? d : []))
      .catch(() => {});
    fetch("/api/finance/bank-accounts")
      .then((r) => r.json())
      .then((d) => setBankAccounts(d.accounts || []))
      .catch(() => {});
  }, []);

  useEscapeKey(onClose);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const amt = parseFloat(amount.replace(",", "."));
    if (!amt || amt <= 0) {
      setError(t("transactionEdit.errorAmount"));
      return;
    }
    if (isTransfer && bankAccountId && toBankAccountId && bankAccountId === toBankAccountId) {
      setError(t("transactionEdit.errorSameAccount"));
      return;
    }

    setSaving(true);
    const body: Record<string, unknown> = {
      amount: amt,
      note: note.trim() || null,
      date,
    };
    if (!isTransfer && categoryId) body.categoryId = categoryId;
    if (bankAccountId) body.bankAccountId = bankAccountId;
    if (isTransfer && toBankAccountId) body.toBankAccountId = toBankAccountId;

    const r = await fetch(`/api/transactions/${transaction.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setError(err.error || t("transactionEdit.errorSave"));
      return;
    }
    onSaved();
    onClose();
  }

  async function handleDelete() {
    if (!confirm(isTransfer ? t("transactionEdit.deleteTransferConfirm") : t("transactionEdit.deleteConfirm"))) return;
    setDeleting(true);
    const r = await fetch(`/api/transactions/${transaction.id}`, { method: "DELETE" });
    setDeleting(false);
    if (!r.ok) {
      alert(t("transactionEdit.errorDelete"));
      return;
    }
    onDeleted?.();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSave}
        className="w-full max-w-md rounded-t-2xl border border-zinc-800 bg-zinc-950 p-5 sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-zinc-100">
              {isTransfer ? t("transactionEdit.editTransfer") : transaction.type === "income" ? t("transactionEdit.editIncome") : t("transactionEdit.editExpense")}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          {/* Valor */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.amount")}</label>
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

          {/* Categoria — só income/expense */}
          {!isTransfer && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.category")}</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.emoji} {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Conta(s) — só mostra quando user tem 2+ contas (com 1, default cuida) */}
          {bankAccounts.length >= 2 && (
            <>
              {isTransfer ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.from")}</label>
                    <select
                      value={bankAccountId}
                      onChange={(e) => setBankAccountId(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                    >
                      {bankAccounts.map((a) => (
                        <option key={a.id} value={a.id} disabled={a.id === toBankAccountId}>
                          {a.emoji || "💰"} {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.to")}</label>
                    <select
                      value={toBankAccountId}
                      onChange={(e) => setToBankAccountId(e.target.value)}
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                    >
                      {bankAccounts.map((a) => (
                        <option key={a.id} value={a.id} disabled={a.id === bankAccountId}>
                          {a.emoji || "💰"} {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.account")}</label>
                  <select
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
                  >
                    <option value="">{t("transactionEdit.none")}</option>
                    {bankAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.emoji || "💰"} {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </>
          )}

          {/* Data */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.date")}</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>

          {/* Nota */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("transactionEdit.description")}</label>
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              placeholder={t("transactionEdit.descriptionPlaceholder")}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-900/50 bg-rose-950/30 p-2 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        <div className="mt-5 flex gap-2">
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting || saving}
            className="flex items-center gap-1.5 rounded-lg border border-rose-900/40 bg-rose-950/20 px-3 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-950/40 disabled:opacity-60"
          >
            <Trash2 size={14} />
            {deleting ? t("transactionEdit.deleting") : t("transactionEdit.delete")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            {tc("cancel")}
          </button>
          <button
            type="submit"
            disabled={saving || deleting}
            className="flex-1 rounded-lg bg-violet-600 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
          >
            {saving ? tc("saving") : tc("save")}
          </button>
        </div>
      </form>
    </div>
  );
}
