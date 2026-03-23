"use client";

import { PREDEFINED_TAGS } from "@/lib/constants";

interface TagSelectorProps {
  value: string | null;
  onChange: (tag: string | null) => void;
  disabled?: boolean;
}

export function TagSelector({ value, onChange, disabled }: TagSelectorProps) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
      {PREDEFINED_TAGS.map((tag) => {
        const selected = value === tag.id;
        return (
          <button
            key={tag.id}
            type="button"
            onClick={() => onChange(selected ? null : tag.id)}
            disabled={disabled}
            className={`
              flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all flex-shrink-0
              ${selected
                ? "ring-1 ring-white/20 shadow-sm"
                : "opacity-60 hover:opacity-90"
              }
              ${disabled ? "cursor-not-allowed" : "cursor-pointer"}
            `}
            style={{
              backgroundColor: selected ? tag.color + "30" : tag.color + "15",
              color: tag.color,
            }}
          >
            <span>{tag.icon}</span>
            <span>{tag.label}</span>
          </button>
        );
      })}
    </div>
  );
}
