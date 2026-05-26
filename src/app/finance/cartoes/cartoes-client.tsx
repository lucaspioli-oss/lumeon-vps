"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { ArrowLeft, Plus, Pencil, Archive, ArchiveRestore } from "lucide-react";
import Link from "next/link";
import { CardFormModal } from "@/components/finance/card-form-modal";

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
  archived: boolean;
  _count?: { transactions: number; invoices: number };
}

function formatBRL(n: number): string {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function CartoesClient() {
  const t = useTranslations("finance");
  const [cards, setCards] = useState<CreditCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [showArchived, setShowArchived] = useState(false);
  const [showBusinessFinances, setShowBusinessFinances] = useState(false);
  const [scope, setScope] = useState<"all" | "personal" | "business">("all");
  const [editing, setEditing] = useState<CreditCard | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (showArchived) params.set("includeArchived", "1");
    if (scope !== "all") params.set("scope", scope);
    const r = await fetch(`/api/finance/credit-cards-managed?${params.toString()}`);
    if (!r.ok) {
      setLoading(false);
      return;
    }
    const data = await r.json();
    setCards(data.cards || []);
    setLoading(false);
  }, [showArchived, scope]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => (r.ok ? r.json() : null))
      .then((s) => {
        if (s?.showBusinessFinances) setShowBusinessFinances(true);
      })
      .catch(() => {});
  }, []);

  async function handleArchive(id: string, archived: boolean) {
    if (!confirm(archived ? t("cardsPage.reactivateConfirm") : t("cardsPage.archiveConfirm"))) return;
    const r = await fetch(`/api/finance/credit-cards-managed/${id}`, {
      method: archived ? "PATCH" : "DELETE",
      headers: archived ? { "Content-Type": "application/json" } : undefined,
      body: archived ? JSON.stringify({ archived: false }) : undefined,
    });
    if (!r.ok) {
      alert(t("cardsPage.errorUpdate"));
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
            aria-label={t("cardsPage.back")}
          >
            <ArrowLeft size={16} />
          </Link>
          <div className="flex-1">
            <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">{t("cardsPage.title")}</h1>
            <p className="text-xs text-zinc-500">
              {t("cardsPage.subtitle")}
            </p>
          </div>
          <button
            onClick={() => setCreating(true)}
            className="flex items-center gap-2 rounded-xl bg-pink-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-pink-500"
          >
            <Plus size={16} /> {t("cardsPage.newCard")}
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
                    scope === s ? "bg-pink-600 text-white" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {s === "all" ? t("cardsPage.filterAll") : s === "personal" ? t("cardsPage.filterPersonal") : t("cardsPage.filterBusiness")}
                </button>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900/40 px-3 py-1.5 text-xs text-zinc-300">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="accent-pink-500"
            />
            {t("cardsPage.showArchived")}
          </label>
        </div>

        {loading ? (
          <div className="text-center text-zinc-500 py-10">{t("cardsPage.loading")}</div>
        ) : cards.length === 0 ? (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/30 p-8 text-center">
            <p className="text-sm text-zinc-400">{t("cardsPage.empty")}</p>
            <button
              onClick={() => setCreating(true)}
              className="mt-3 rounded-lg bg-pink-600 px-4 py-2 text-sm font-medium text-white hover:bg-pink-500"
            >
              {t("cardsPage.createFirst")}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {cards.map((c) => (
              <div
                key={c.id}
                className={`rounded-2xl border bg-gradient-to-br p-4 transition ${
                  c.archived
                    ? "border-zinc-800 opacity-60"
                    : "border-zinc-800 hover:border-zinc-700"
                }`}
                style={{
                  background: c.archived
                    ? undefined
                    : `linear-gradient(135deg, ${c.color}30 0%, ${c.color}10 100%)`,
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-10 w-10 flex-none items-center justify-center rounded-xl text-lg"
                      style={{ background: `${c.color}40`, color: c.color }}
                    >
                      {c.emoji || "💳"}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 truncate">
                        <span className="truncate font-medium text-zinc-100">{c.name}</span>
                        {c.scope === "business" && showBusinessFinances && (
                          <span className="flex-none rounded-md bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                            PJ
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-zinc-500">
                        {c.brand || t("cardsPage.cardFallback")}
                        {c.lastDigits && ` · ••${c.lastDigits}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-none gap-1">
                    <button
                      onClick={() => setEditing(c)}
                      className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                      title={t("cardsPage.edit")}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => handleArchive(c.id, c.archived)}
                      className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-rose-400"
                      title={c.archived ? t("cardsPage.reactivate") : t("cardsPage.archive")}
                    >
                      {c.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                    </button>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-zinc-500">{t("cardsPage.limit")}</div>
                    <div className="font-medium text-zinc-100">{formatBRL(c.creditLimit)}</div>
                  </div>
                  <div>
                    <div className="text-zinc-500">{t("cardsPage.closingDay")}</div>
                    <div className="font-medium text-zinc-100">{c.closingDay}</div>
                  </div>
                  <div>
                    <div className="text-zinc-500">{t("cardsPage.dueDay")}</div>
                    <div className="font-medium text-zinc-100">{c.dueDay}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {(creating || editing) && (
          <CardFormModal
            card={editing}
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
