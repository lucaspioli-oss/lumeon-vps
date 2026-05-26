"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";

interface BankAccount {
  id: string;
  name: string;
  type: string;
  scope: string;
  balance: number;
  initialBalance: number;
  color: string;
  emoji: string | null;
  isDefault: boolean;
}

interface Props {
  account: BankAccount | null;
  showBusinessFinances: boolean;
  onClose: () => void;
  onSaved: () => void;
}

const TYPES = [
  { value: "checking", labelKey: "accountForm.typeChecking" },
  { value: "savings", labelKey: "accountForm.typeSavings" },
  { value: "wallet", labelKey: "accountForm.typeWallet" },
  { value: "investment", labelKey: "accountForm.typeInvestment" },
  { value: "other", labelKey: "accountForm.typeOther" },
] as const;

const COLORS = [
  "#8B5CF6", "#00E5FF", "#FF2E9F", "#22C55E", "#F59E0B",
  "#EF4444", "#3B82F6", "#EC4899", "#10B981", "#64748B",
];

const EMOJIS = ["💰", "🏦", "💳", "💵", "🪙", "📊", "💎", "🎯", "🏠", "🚀"];

export function AccountFormModal({ account, showBusinessFinances, onClose, onSaved }: Props) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const isEditing = !!account;
  const [name, setName] = useState(account?.name ?? "");
  const [type, setType] = useState(account?.type ?? "checking");
  const [scope, setScope] = useState(account?.scope ?? "personal");
  const [initialBalance, setInitialBalance] = useState(
    account ? String(account.initialBalance) : "0",
  );
  const [color, setColor] = useState(account?.color ?? "#8B5CF6");
  const [emoji, setEmoji] = useState(account?.emoji ?? "💰");
  const [isDefault, setIsDefault] = useState(account?.isDefault ?? false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError(t("accountForm.errorName"));
      return;
    }
    setSaving(true);
    setError(null);

    const body: Record<string, unknown> = {
      name: name.trim(),
      type,
      scope,
      color,
      emoji: emoji || null,
      isDefault,
    };
    if (!isEditing) {
      body.initialBalance = parseFloat(initialBalance.replace(",", ".")) || 0;
    } else {
      // Em edição, permitir alterar initialBalance recalcula balance
      const ib = parseFloat(initialBalance.replace(",", "."));
      if (!Number.isNaN(ib) && ib !== account!.initialBalance) {
        body.initialBalance = ib;
      }
    }

    const url = isEditing
      ? `/api/finance/bank-accounts/${account!.id}`
      : `/api/finance/bank-accounts`;
    const method = isEditing ? "PATCH" : "POST";

    const r = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      setError(err.error || t("accountForm.errorSave"));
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
            {isEditing ? t("accountForm.editTitle") : t("accountForm.newTitle")}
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
          {/* Preview */}
          <div className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
            <div
              className="flex h-12 w-12 items-center justify-center rounded-xl text-xl"
              style={{ background: `${color}20`, color }}
            >
              {emoji || "💰"}
            </div>
            <div className="min-w-0">
              <div className="truncate font-medium text-zinc-100">{name || t("accountForm.accountNamePreview")}</div>
              <div className="text-xs text-zinc-500">{(() => { const found = TYPES.find((opt) => opt.value === type); return found ? t(found.labelKey) : ""; })()}</div>
            </div>
          </div>

          {/* Nome */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("accountForm.name")}</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("accountForm.namePlaceholder")}
              maxLength={60}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            />
          </div>

          {/* Tipo */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("accountForm.type")}</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            >
              {TYPES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>

          {/* Escopo (só se opt-in) */}
          {showBusinessFinances && (
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-400">{t("accountForm.category")}</label>
              <div className="flex gap-2">
                {(["personal", "business"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScope(s)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm transition ${
                      scope === s
                        ? "border-violet-500 bg-violet-500/10 text-violet-200"
                        : "border-zinc-800 bg-zinc-900 text-zinc-400 hover:border-zinc-700"
                    }`}
                  >
                    {s === "personal" ? t("accountForm.scopePersonal") : t("accountForm.scopeBusiness")}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Saldo inicial */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">
              {t("accountForm.balanceLabel", { kind: isEditing ? t("accountForm.balanceInitial") : t("accountForm.balanceCurrent") })}
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              placeholder="0,00"
              className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-violet-500"
            />
            {isEditing && (
              <p className="mt-1 text-[10px] text-zinc-500">
                {t("accountForm.recalcHint")}
              </p>
            )}
          </div>

          {/* Cor */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("accountForm.color")}</label>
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
                  aria-label={c}
                />
              ))}
            </div>
          </div>

          {/* Emoji */}
          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-400">{t("accountForm.emoji")}</label>
            <div className="flex flex-wrap gap-2">
              {EMOJIS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => setEmoji(e)}
                  className={`flex h-9 w-9 items-center justify-center rounded-lg border text-lg transition ${
                    emoji === e
                      ? "border-violet-500 bg-violet-500/10"
                      : "border-zinc-800 bg-zinc-900 hover:border-zinc-700"
                  }`}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>

          {/* Default */}
          <label className="flex items-center gap-2 text-sm text-zinc-300">
            <input
              type="checkbox"
              checked={isDefault}
              onChange={(e) => setIsDefault(e.target.checked)}
              className="accent-violet-500"
            />
            {t("accountForm.makeDefault")}
          </label>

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
            className="flex-1 rounded-lg bg-violet-600 py-2.5 text-sm font-medium text-white hover:bg-violet-500 disabled:opacity-60"
          >
            {saving ? tc("saving") : isEditing ? tc("save") : tc("create")}
          </button>
        </div>
      </form>
    </div>
  );
}
