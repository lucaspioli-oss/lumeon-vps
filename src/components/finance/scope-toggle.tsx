"use client";

import { Briefcase, User as UserIcon, Layers } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export type Scope = "all" | "personal" | "business";

interface Props {
  value: Scope;
  onChange: (s: Scope) => void;
  /** Compact = só ícones (mobile). Default = ícone + label. */
  compact?: boolean;
  className?: string;
}

const OPTS: {
  value: Scope;
  labelKey: string;
  hintKey: string;
  Icon: React.ComponentType<{ size?: number; className?: string }>;
}[] = [
  {
    value: "all",
    labelKey: "scope.all",
    hintKey: "scope.allHint",
    Icon: Layers,
  },
  {
    value: "personal",
    labelKey: "scope.personal",
    hintKey: "scope.personalHint",
    Icon: UserIcon,
  },
  {
    value: "business",
    labelKey: "scope.business",
    hintKey: "scope.businessHint",
    Icon: Briefcase,
  },
];

export function ScopeToggle({ value, onChange, compact, className }: Props) {
  const t = useTranslations("finance");
  return (
    <div
      className={cn(
        "inline-flex rounded-xl border border-zinc-800 bg-zinc-900/40 p-1 text-xs",
        className,
      )}
      role="tablist"
      title={t("scope.filterTitle")}
    >
      {OPTS.map(({ value: v, labelKey, hintKey, Icon }) => {
        const label = t(labelKey);
        const hint = t(hintKey);
        return (
        <button
          key={v}
          role="tab"
          aria-selected={value === v}
          aria-label={t("scope.filterAria", { label, hint })}
          title={hint}
          onClick={() => onChange(v)}
          className={cn(
            "flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition",
            value === v
              ? "bg-cyan-600 text-white"
              : "text-zinc-400 hover:text-zinc-200",
          )}
        >
          <Icon size={12} />
          {!compact && <span>{label}</span>}
        </button>
        );
      })}
    </div>
  );
}
