"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { Castle } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface CommonTemplate {
  id: string;
  name: string;
  previewUrl: string;
  thumbnailUrl: string | null;
}

interface FirstRoomModalProps {
  templates: CommonTemplate[];
  onClaim: (templateId: string) => Promise<void>;
}

export function FirstRoomModal({ templates, onClaim }: FirstRoomModalProps) {
  const t = useTranslations("room");
  const [selected, setSelected] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const config = ROOM_RARITY_CONFIG.common;

  const handleConfirm = async () => {
    if (!selected) return;
    setClaiming(true);
    try {
      await onClaim(selected);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-8 bg-zinc-50 dark:bg-[#0B0F1A]">
      <div className="w-full max-w-lg text-center space-y-6">
        {/* Icon */}
        <div className="mx-auto w-16 h-16 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center">
          <Castle className="w-8 h-8 text-primary-400" />
        </div>

        {/* Title */}
        <div>
          <h1 className="text-xl font-bold text-zinc-100">
            {t("firstRoom.title")}
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            {t("firstRoom.subtitle")}
          </p>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-2 gap-3">
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              onClick={() => setSelected(tpl.id)}
              className={cn(
                "relative rounded-xl overflow-hidden border-2 transition-all",
                selected === tpl.id
                  ? "border-primary-500 ring-2 ring-primary-500/30 scale-[1.02]"
                  : "border-zinc-700 hover:border-zinc-500"
              )}
            >
              <div className="aspect-square bg-zinc-900">
                <img
                  src={tpl.thumbnailUrl || tpl.previewUrl}
                  alt={tpl.name}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-2 bg-white dark:bg-surface-card">
                <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-100 truncate">
                  {tpl.name}
                </p>
                <span
                  className={cn(
                    "inline-block mt-0.5 px-1.5 py-0.5 text-[9px] font-bold rounded-full border",
                    config.colors.badge
                  )}
                >
                  {t("free")}
                </span>
              </div>

              {selected === tpl.id && (
                <div className="absolute top-2 right-2 w-5 h-5 rounded-full bg-primary-500 flex items-center justify-center">
                  <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Confirm */}
        <button
          onClick={handleConfirm}
          disabled={!selected || claiming}
          className={cn(
            "w-full py-3 text-sm font-semibold rounded-xl transition-colors",
            selected
              ? "bg-primary-600 hover:bg-primary-500 text-white"
              : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
          )}
        >
          {claiming ? (
            <DotSpinner size="sm" className="mx-auto" />
          ) : (
            t("firstRoom.confirm")
          )}
        </button>
      </div>
    </div>
  );
}
