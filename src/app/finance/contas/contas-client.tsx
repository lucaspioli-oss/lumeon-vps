"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { ArrowLeft, Plus, Pencil, Archive, Star, ArchiveRestore } from "lucide-react";
import Link from "next/link";
import { AccountFormModal } from "@/components/finance/account-form-modal";

interface BankAccount {
  id: string;
  name: string;
  type: string;
  scope: string;
  balance: number;
  initialBalance: number;
  currency: string;
  color: string;
  emoji: string | null;
  isDefault: boolean;
  archived: boolean;
  _count?: { transactions: number; transfersIn: number };
}

const TYPE_LABEL_KEYS: Record<string, string> = {
  checking: "accountsPage.typeChecking",
  savings: "accountsPage.typeSavings",
  wallet: "accountsPage.typeWallet",
  investment: "accountsPage.typeInvestment",
  other: "accountsPage.typeOther",
};

function formatBRL(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function ContasClient() {
  const t = useTranslations("finance");
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [showBusinessFinances, setShowBusinessFinances] = useState(false);
  const [scope, setScope] = useState<"all" | "personal" | "business">("all");
  const [editing, setEditing] = useState<BankAccount | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (showArchived) params.set("includeArchived", "1");
    if (scope !== "all") params.set("scope", scope);
    const r = await fetch(`/api/finance/bank-accounts?${params.toString()}`);
    if (!r.ok) {
      setLoading(false);
      return;
    }
    const data = await r.json();
    setAccounts(data.accounts || []);
    setLoading(false);
  }, [showArchived, scope]);

  useEffect(() => {
    load();
  }, [load]);

  // Carrega setting PF/PJ
  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s?.showBusinessFinances) setShowBusinessFinances(true);
      })
      .catch(() => {});
  }, []);

  const totalActive = accounts.filter((a) => !a.archived).reduce((s, a) => s + a.balance, 0);

  async function handleArchive(id: string, archived: boolean) {
    if (!confirm(archived ? t("accountsPage.reactivateConfirm") : t("accountsPage.archiveConfirm"))) return;
    const r = await fetch(`/api/finance/bank-accounts/${id}`, {
      method: archived ? "PATCH" : "DELETE",
      headers: archived ? { "Content-Type": "application/json" } : undefined,
      body: archived ? JSON.stringify({ archived: false }) : undefined,
    });
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      alert(err.error || t("accountsPage.errorUpdate"));
      return;
    }
    load();
  }

  async function handleSetDefault(id: string) {
    const r = await fetch(`/api/finance/bank-accounts/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isDefault: true }),
    });
    if (!r.ok) {
      alert(t("accountsPage.errorSetDefault"));
      return;
    }
    load();
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4 sm:pb-6">
        <div className="mb-4 flex items-center gap-3">
          <Link
            href="/finance"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/40 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            aria-label={t("accountsPage.back")}
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">{t("accountsPage.title")}</h1>
            <p className="text-xs text-zinc-500">
              {t("accountsPage.subtitle")}
            </p>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-2 rounded-xl bg-violet-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-violet-500"
          >
            <Plus size={16} /> {t("accountsPage.newAccount")}
          </button>
        </div>

        {/* Filtros */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {showBusinessFinances && (
            <div className="flex rounded-xl border border-zinc-800 bg-zinc-900/40 p-1 text-xs">
              {(["all", "personal", "business"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={`px-3 py-1.5 rounded-lg transition ${
                    scope === s ? "bg-violet-600 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {s === "all" ? t("accountsPage.filterAll") : s === "personal" ? t("accountsPage.filterPersonal") : t("accountsPage.filterBusiness")}
                </button>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-violet-500"
            />
            {t("accountsPage.showArchived")}
          </label>
        </div>

        {/* Card de saldo total */}
        <div className="mb-6 rounded-2xl border border-zinc-800 bg-gradient-to-br from-violet-950/40 to-zinc-900/40 p-5">
          <div className="text-xs uppercase tracking-wide text-zinc-400">{t("accountsPage.totalBalance")}</div>
          <div className="mt-1 text-3xl font-bold text-zinc-100">{formatBRL(totalActive)}</div>
          <div className="mt-1 text-xs text-zinc-500">
            {t("accountsPage.activeAccountsSum", { count: accounts.filter((a) => !a.archived).length })}
          </div>
        </div>

        {/* Lista de contas */}
        {loading ? (
          <div className="text-center text-zinc-500 py-10">{t("accountsPage.loading")}</div>
        ) : accounts.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <p className="text-sm text-zinc-400">{t("accountsPage.empty")}</p>
            <button
              onClick={() => setCreating(true)}
              className="mt-3 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
            >
              {t("accountsPage.createFirst")}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {accounts.map((a) => (
              <div
                key={a.id}
                className={`relative rounded-2xl border bg-zinc-900/40 p-4 transition ${
                  a.archived
                    ? "border-zinc-800 opacity-60"
                    : "border-zinc-800 hover:border-zinc-700"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-lg"
                      style={{ background: `${a.color}20`, color: a.color }}
                    >
                      {a.emoji || "💰"}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate font-medium text-zinc-100">{a.name}</span>
                        {a.isDefault && (
                          <span className="flex-none rounded-md bg-violet-500/20 px-1.5 py-0.5 text-[10px] font-medium text-violet-300">
                            {t("accountsPage.defaultLabel")}
                          </span>
                        )}
                        {a.scope === "business" && showBusinessFinances && (
                          <span className="flex-none rounded-md bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                            PJ
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {TYPE_LABEL_KEYS[a.type] ? t(TYPE_LABEL_KEYS[a.type]) : a.type}
                        {a._count && ` · ${t("accountsPage.movements", { count: a._count.transactions + a._count.transfersIn })}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-none gap-1">
                    {!a.archived && !a.isDefault && (
                      <button
                        onClick={() => handleSetDefault(a.id)}
                        className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-violet-400"
                        title={t("accountsPage.makeDefault")}
                      >
                        <Star size={14} />
                      </button>
                    )}
                    <button
                      onClick={() => setEditing(a)}
                      className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                      title={t("accountsPage.edit")}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => handleArchive(a.id, a.archived)}
                      className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                      title={a.archived ? t("accountsPage.reactivate") : t("accountsPage.archive")}
                    >
                      {a.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                    </button>
                  </div>
                </div>
                <div className="mt-3 text-2xl font-semibold text-zinc-100">
                  {formatBRL(a.balance)}
                </div>
              </div>
            ))}
          </div>
        )}

        {(creating || editing) && (
          <AccountFormModal
            account={editing}
            showBusinessFinances={showBusinessFinances}
            onClose={() => {
              setCreating(false);
              setEditing(null);
            }}
            onSaved={() => {
              setCreating(false);
              setEditing(null);
              load();
            }}
          />
        )}
      </main>
    </>
  );
}
