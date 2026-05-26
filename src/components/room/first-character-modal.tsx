"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { Users } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface StarterCharacter {
  id: string;
  name: string;
  previewUrl: string;
  starterGender: string | null;
}

interface FirstCharacterModalProps {
  characters: StarterCharacter[];
  onClaim: (characterId: string) => Promise<void>;
}

export function FirstCharacterModal({ characters, onClaim }: FirstCharacterModalProps) {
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
          <Users className="w-8 h-8 text-primary-400" />
        </div>

        {/* Title */}
        <div>
          <h1 className="text-xl font-bold text-zinc-100">
            {t("firstCharacter.title")}
          </h1>
          <p className="text-sm text-zinc-500 mt-1">
            {t("firstCharacter.subtitle")}
          </p>
        </div>

        {/* Grid */}
        <div className="grid grid-cols-2 gap-4">
          {characters.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c.id)}
              className={cn(
                "relative rounded-xl overflow-hidden border-2 transition-all",
                selected === c.id
                  ? "border-primary-500 ring-2 ring-primary-500/30 scale-[1.02]"
                  : "border-zinc-700 hover:border-zinc-500"
              )}
            >
              <div className="aspect-square bg-zinc-900">
                <video
                  src={c.previewUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-2.5 bg-white dark:bg-surface-card">
                <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                  {c.name}
                </p>
                <div className="flex items-center gap-2 mt-0.5">
                  <span
                    className={cn(
                      "inline-block px-1.5 py-0.5 text-[9px] font-bold rounded-full border",
                      config.colors.badge
                    )}
                  >
                    {t("free")}
                  </span>
                  {c.starterGender && (
                    <span className="text-[10px] text-zinc-500">
                      {c.starterGender === "female" ? "♀" : "♂"}
                    </span>
                  )}
                </div>
              </div>

              {selected === c.id && (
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
            t("firstCharacter.confirm")
          )}
        </button>
      </div>
    </div>
  );
}
