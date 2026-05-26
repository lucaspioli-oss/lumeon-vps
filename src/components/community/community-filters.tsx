"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CommunityModule, CommunityType } from "@prisma/client";

const MODULE_OPTIONS: Array<{ value: CommunityModule; labelKey: string; emoji: string }> = [
  { value: "TREINO", labelKey: "treino", emoji: "🏋️" },
  { value: "FINANCEIRO", labelKey: "financeiro", emoji: "💰" },
  { value: "HABITOS", labelKey: "habitos", emoji: "🧠" },
  { value: "REFEICAO", labelKey: "refeicao", emoji: "🥗" },
  { value: "FERRAMENTAS", labelKey: "ferramentas", emoji: "🎯" },
];

interface Props {
  currentModule: CommunityModule | null;
  currentType: CommunityType | null;
  currentQuery: string;
}

export function CommunityFilters({ currentModule, currentType, currentQuery }: Props) {
  const t = useTranslations("community");
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(currentQuery);

  // Debounce de busca
  useEffect(() => {
    const handle = setTimeout(() => {
      const next = new URLSearchParams(params.toString());
      if (q) next.set("q", q);
      else next.delete("q");
      router.push(`/comunidade/explorar?${next.toString()}`);
    }, 350);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  function setFilter(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.push(`/comunidade/explorar?${next.toString()}`);
  }

  return (
    <div className="space-y-4 mb-6">
      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("filters.searchPlaceholder")}
          className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-surface-card border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60"
        />
        {q && (
          <button
            type="button"
            onClick={() => setQ("")}
            aria-label={t("filters.clearSearch")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Module + Type chips */}
      <div className="flex flex-wrap gap-2">
        <FilterChip
          active={currentModule === null}
          onClick={() => setFilter("module", null)}
        >
          {t("filters.allThemes")}
        </FilterChip>
        {MODULE_OPTIONS.map((opt) => (
          <FilterChip
            key={opt.value}
            active={currentModule === opt.value}
            onClick={() =>
              setFilter("module", currentModule === opt.value ? null : opt.value)
            }
          >
            <span className="mr-1">{opt.emoji}</span>
            {t(`filters.modules.${opt.labelKey}`)}
          </FilterChip>
        ))}

        <span className="w-px bg-slate-700 mx-1" aria-hidden />

        <FilterChip
          active={currentType === "OFFICIAL"}
          onClick={() =>
            setFilter("type", currentType === "OFFICIAL" ? null : "OFFICIAL")
          }
        >
          {t("filters.official")}
        </FilterChip>
        <FilterChip
          active={currentType === "USER_CREATED"}
          onClick={() =>
            setFilter(
              "type",
              currentType === "USER_CREATED" ? null : "USER_CREATED",
            )
          }
        >
          {t("filters.userCreated")}
        </FilterChip>
      </div>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "px-3 py-1.5 rounded-full text-sm font-medium transition-colors border",
        active
          ? "bg-primary-500/20 border-primary-500/60 text-primary-200"
          : "bg-surface-card border-slate-700/60 text-zinc-400 hover:text-zinc-200 hover:border-slate-600",
      )}
    >
      {children}
    </button>
  );
}
