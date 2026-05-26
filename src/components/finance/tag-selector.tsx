"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Plus, X, Tag as TagIcon, Loader2 } from "lucide-react";

interface FinanceTag {
  id: string;
  name: string;
  color: string;
  emoji: string | null;
}

interface TagSelectorProps {
  selected: string[]; // ids
  onChange: (ids: string[]) => void;
  maxTags?: number;
}

const DEFAULT_COLORS = [
  "#8B5CF6",
  "#06B6D4",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#3B82F6",
  "#EF4444",
];

export function TagSelector({ selected, onChange, maxTags = 8 }: TagSelectorProps) {
  const t = useTranslations("finance");
  const [tags, setTags] = useState<FinanceTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  const fetchTags = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/finance/tags");
      if (!res.ok) return;
      const data = await res.json();
      setTags(data.tags ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  const toggle = (id: string) => {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
    } else if (selected.length < maxTags) {
      onChange([...selected, id]);
    }
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const color = DEFAULT_COLORS[tags.length % DEFAULT_COLORS.length];
      const res = await fetch("/api/finance/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, color }),
      });
      if (!res.ok) return;
      const data = await res.json();
      const created = data.tag as FinanceTag;
      setTags((prev) => [created, ...prev]);
      onChange([...selected, created.id]);
      setNewName("");
      setShowCreate(false);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div>
      <label className="mb-1 flex items-center gap-1 text-xs font-medium text-zinc-400">
        <TagIcon size={11} />
        {t("tags.label")}
      </label>

      {loading ? (
        <div className="h-8 animate-pulse rounded-lg bg-zinc-900/40" />
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((tag) => {
            const isSelected = selected.includes(tag.id);
            return (
              <button
                type="button"
                key={tag.id}
                onClick={() => toggle(tag.id)}
                className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition ${
                  isSelected
                    ? "border-transparent text-zinc-950"
                    : "border-zinc-700 bg-zinc-900/40 text-zinc-400 hover:border-zinc-600"
                }`}
                style={
                  isSelected
                    ? {
                        backgroundColor: tag.color,
                        boxShadow: `0 0 8px ${tag.color}55`,
                      }
                    : undefined
                }
              >
                {tag.emoji && <span>{tag.emoji}</span>}
                {tag.name}
              </button>
            );
          })}

          {!showCreate ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="flex items-center gap-1 rounded-full border border-dashed border-zinc-700 px-2 py-0.5 text-[11px] text-zinc-500 transition hover:border-violet-500 hover:text-violet-300"
            >
              <Plus size={10} /> {t("tags.new")}
            </button>
          ) : (
            <div className="flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/10 px-2 py-0.5">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreate();
                  }
                  if (e.key === "Escape") {
                    setShowCreate(false);
                    setNewName("");
                  }
                }}
                placeholder={t("tags.namePlaceholder")}
                autoFocus
                maxLength={40}
                className="w-20 bg-transparent text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCreate}
                disabled={creating || !newName.trim()}
                className="text-violet-300 disabled:opacity-50"
              >
                {creating ? <Loader2 size={10} className="animate-spin" /> : <Plus size={10} />}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowCreate(false);
                  setNewName("");
                }}
                className="text-zinc-500 hover:text-zinc-200"
              >
                <X size={10} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
