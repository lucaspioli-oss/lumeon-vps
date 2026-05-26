"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { createPortal } from "react-dom";
import { X, Plus, Save, Loader2, Tags, Pencil, Trash2 } from "lucide-react";

interface Category {
  id: string;
  name: string;
  emoji: string;
  color: string;
  isDefault: boolean;
}

interface CategoryManagerModalProps {
  open: boolean;
  onClose: () => void;
  onChanged?: () => void;
}

const PALETTE = [
  "#ef4444",
  "#f97316",
  "#f59e0b",
  "#10b981",
  "#06b6d4",
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];

const EMOJI_SUGGESTIONS = [
  "🍔",
  "🚗",
  "🏠",
  "💊",
  "🎮",
  "📚",
  "🛒",
  "💰",
  "✈️",
  "📱",
  "💡",
  "🎁",
  "🍿",
  "👕",
  "⚽",
  "🐾",
];

export function CategoryManagerModal({
  open,
  onClose,
  onChanged,
}: CategoryManagerModalProps) {
  const t = useTranslations("finance");
  const tc = useTranslations("common");
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftEmoji, setDraftEmoji] = useState("📌");
  const [draftColor, setDraftColor] = useState(PALETTE[0]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/categories");
      if (res.ok) {
        const data = await res.json();
        setCategories(Array.isArray(data) ? data : []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      fetch_();
      setEditingId(null);
      setDraftName("");
      setDraftEmoji("📌");
      setDraftColor(PALETTE[0]);
      setError(null);
    }
  }, [open, fetch_]);

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const startEdit = (c: Category) => {
    setEditingId(c.id);
    setDraftName(c.name);
    setDraftEmoji(c.emoji);
    setDraftColor(c.color);
    setError(null);
  };

  const startNew = () => {
    setEditingId("__new__");
    setDraftName("");
    setDraftEmoji("📌");
    setDraftColor(PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    setError(null);
  };

  const handleSave = async () => {
    const name = draftName.trim();
    if (!name) {
      setError(t("categoryManager.errorName"));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const isNew = editingId === "__new__";
      const url = isNew
        ? "/api/categories"
        : `/api/categories/${editingId}`;
      const res = await fetch(url, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          emoji: draftEmoji,
          color: draftColor,
        }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json?.error ?? t("categoryManager.errorSave"));
      }
      await fetch_();
      setEditingId(null);
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("categoryManager.errorSave"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(t("categoryManager.deleteConfirm"))) return;
    setError(null);
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    if (res.ok) {
      await fetch_();
      onChanged?.();
    } else {
      const json = await res.json().catch(() => ({}));
      const details = json?.details;
      const detailsLine = details
        ? ` ${t("categoryManager.deleteDetails", { transactions: details.transactions ?? 0, recurring: details.recurring ?? 0, budgets: details.budgets ?? 0 })}`
        : "";
      setError(`${json?.error ?? t("categoryManager.deleteFailed")}${detailsLine}. ${json?.hint ?? ""}`);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative w-full max-w-lg overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl max-h-[90vh] flex flex-col">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
              <Tags size={16} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-100">
                {t("categoryManager.title")}
              </h2>
              <p className="text-[11px] text-zinc-500">
                {t("categoryManager.subtitle")}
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

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-xs text-rose-300">
              {error}
            </div>
          )}

          {/* Edit/Create panel */}
          {editingId !== null && (
            <div className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-3 space-y-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={t("categoryManager.namePlaceholder")}
                  maxLength={40}
                  autoFocus
                  className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900/60 px-3 py-1.5 text-sm text-zinc-200 focus:border-violet-500 focus:outline-none"
                />
                <input
                  type="text"
                  value={draftEmoji}
                  onChange={(e) => setDraftEmoji(e.target.value.slice(0, 4))}
                  className="w-12 rounded-lg border border-zinc-800 bg-zinc-900/60 px-2 py-1.5 text-center text-base focus:border-violet-500 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {EMOJI_SUGGESTIONS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setDraftEmoji(e)}
                    className={`flex h-7 w-7 items-center justify-center rounded-md text-sm transition ${
                      draftEmoji === e
                        ? "border border-violet-400 bg-violet-500/20"
                        : "hover:bg-zinc-800/60"
                    }`}
                  >
                    {e}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PALETTE.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setDraftColor(color)}
                    className={`h-6 w-6 rounded-full border-2 transition ${
                      draftColor === color ? "border-zinc-200 scale-110" : "border-transparent"
                    }`}
                    style={{ backgroundColor: color }}
                    aria-label={t("categoryManager.colorAria", { color })}
                  />
                ))}
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingId(null)}
                  className="rounded-lg border border-zinc-700 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-zinc-600"
                >
                  {tc("cancel")}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="flex items-center gap-1.5 rounded-lg bg-violet-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-violet-400 disabled:opacity-60"
                >
                  {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
                  {tc("save")}
                </button>
              </div>
            </div>
          )}

          {/* Add button */}
          {editingId === null && (
            <button
              type="button"
              onClick={startNew}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 px-3 py-2 text-xs text-zinc-400 transition hover:border-violet-500 hover:text-violet-300"
            >
              <Plus size={14} /> {t("categoryManager.newCategory")}
            </button>
          )}

          {/* List */}
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-12 animate-pulse rounded-xl bg-zinc-900/40" />
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {categories.map((c) => (
                <div
                  key={c.id}
                  className={`group flex items-center gap-3 rounded-xl border border-zinc-800/60 bg-zinc-900/30 p-2.5 transition hover:border-zinc-700 ${editingId === c.id ? "ring-1 ring-violet-500/40" : ""}`}
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-base"
                    style={{ background: `${c.color}20` }}
                  >
                    {c.emoji}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-zinc-200">{c.name}</div>
                    {c.isDefault && (
                      <div className="text-[10px] text-zinc-500">{t("categoryManager.defaultLabel")}</div>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-0.5 opacity-0 transition group-hover:opacity-100">
                    <button
                      onClick={() => startEdit(c)}
                      className="rounded-md p-1 text-zinc-500 transition hover:bg-zinc-800/60 hover:text-zinc-200"
                      aria-label={tc("edit")}
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      onClick={() => handleDelete(c.id)}
                      className="rounded-md p-1 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-400"
                      aria-label={tc("delete")}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
