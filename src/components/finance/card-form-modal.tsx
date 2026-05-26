"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";

interface CreditCard {
  id: string;
  name: string;
  brand: string | null;
  lastDigits: string | null;
  scope: string;
  creditLimit: number;
  closingDay: number;
  dueDay: number;
  color: string;
  emoji: string | null;
  paymentBankAccountId?: string | null;
}

interface BankAccountOption {
  id: string;
  name: string;
  emoji: string | null;
}

interface Props {
  card: CreditCard | null;
  showBusinessFinances: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const BRANDS = ["Visa", "Mastercard", "Elo", "American Express", "Hipercard", "Outro"];
const COLORS = ["#FF2E9F", "#8B5CF6", "#00E5FF", "#22C55E", "#F59E0B", "#EF4444", "#3B82F6", "#EC4899"];
const EMOJIS = ["💳", "💎", "🪪", "🛒", "✈️", "🍔"];

export function CardFormModal({ card, showBusinessFinances, onClose, onSaved }: Props) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const isEditing = !!card;
  const [name, setName] = useState(card?.name ?? "");
  const [brand, setBrand] = useState(card?.brand ?? "");
  const [lastDigits, setLastDigits] = useState(card?.lastDigits ?? "");
  const [scope, setScope] = useState(card?.scope ?? "personal");
  const [creditLimit, setCreditLimit] = useState(String(card?.creditLimit ?? 0));
  const [closingDay, setClosingDay] = useState(String(card?.closingDay ?? 20));
  const [dueDay, setDueDay] = useState(String(card?.dueDay ?? 28));
  const [color, setColor] = useState(card?.color ?? "#FF2E9F");
  const [emoji, setEmoji] = useState(card?.emoji ?? "💳");
  const [paymentBankAccountId, setPaymentBankAccountId] = useState<string>(
    card?.paymentBankAccountId ?? "",
  );
  const [accounts, setAccounts] = useState<BankAccountOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    fetch("/api/finance/bank-accounts")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.accounts) {
          setAccounts(
            d.accounts.map((a: { id: string; name: string; emoji: string | null }) => ({
              id: a.id,
              name: a.name,
              emoji: a.emoji,
            })),
          );
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(t("cardForm.errorName"));
      return;
    }
    setSaving(true);
    setError(null);

    const body = {
      name: name.trim(),
      brand: brand || null,
      lastDigits: lastDigits || null,
      scope,
      creditLimit: parseFloat(creditLimit.replace(",", ".")) || 0,
      closingDay: parseInt(closingDay) || 20,
      dueDay: parseInt(dueDay) || 28,
      color,
      emoji: emoji || null,
      paymentBankAccountId: paymentBankAccountId || null,
    };

    const url = isEditing
      ? `/api/finance/credit-cards-managed/${card!.id}`
      : `/api/finance/credit-cards-managed`;
    const method = isEditing ? "PATCH" : "POST";

    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setError(err.error || t("cardForm.errorSave"));
      return;
    }
    onSaved();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
      onClick={onClose}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-t-2xl border border-zinc-800 bg-zinc-950 p-5 sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold text-zinc-100">
            {isEditing ? t("cardForm.editTitle") : t("cardForm.newTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.name")}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("cardForm.namePlaceholder")}
              maxLength={60}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.brand")}</label>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
              >
                <option value="">—</option>
                {BRANDS.map((b) => (
                  <option key={b} value={b}>
                    {b === "Outro" ? t("cardForm.brandOther") : b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.lastDigits")}</label>
              <input
                value={lastDigits}
                onChange={(e) => setLastDigits(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="0000"
                inputMode="numeric"
                maxLength={4}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
              />
            </div>
          </div>

          {showBusinessFinances && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.category")}</label>
              <div className="flex gap-2">
                {(["personal", "business"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm transition ${
                      scope === s
                        ? "border-pink-500 bg-pink-500/10 text-pink-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    {s === "personal" ? t("cardForm.scopePersonal") : t("cardForm.scopeBusiness")}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.limit")}</label>
            <input
              value={creditLimit}
              onChange={(e) => setCreditLimit(e.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.closingDay")}</label>
              <input
                value={closingDay}
                onChange={(e) => setClosingDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
                inputMode="numeric"
                placeholder="20"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.dueDay")}</label>
              <input
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value.replace(/\D/g, "").slice(0, 2))}
                inputMode="numeric"
                placeholder="28"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
              />
            </div>
          </div>

          {accounts.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">
                {t("cardForm.paymentAccount")}
                <span className="ml-1 text-zinc-500">{t("cardForm.paymentAccountOptional")}</span>
              </label>
              <select
                value={paymentBankAccountId}
                onChange={(e) => setPaymentBankAccountId(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-pink-500"
              >
                <option value="">{t("cardForm.noneOption")}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.emoji ? `${a.emoji} ` : ""}
                    {a.name}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-zinc-500">
                {t("cardForm.paymentAccountHint")}
              </p>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.color")}</label>
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`h-8 w-8 rounded-lg ring-2 ring-transparent transition ${
                    color === c ? "ring-zinc-100" : ""
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("cardForm.emoji")}</label>
            <div className="flex flex-wrap gap-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border text-lg transition ${
                    emoji === e
                      ? "border-pink-500 bg-pink-500/10"
                      : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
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
            onClick={onClose}
            className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 py-2.5 text-sm font-medium text-zinc-300 hover:bg-zinc-800"
          >
            {tc("cancel")}
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 rounded-lg bg-pink-600 py-2.5 text-sm font-medium text-white hover:bg-pink-500 disabled:opacity-60"
          >
            {saving ? tc("saving") : isEditing ? tc("save") : tc("create")}
          </button>
        </div>
      </form>
    </div>
  );
}
