"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useComposer } from "./composer-provider";

interface Props {
  themeColor?: string;
  glowColor?: string;
}

export function FloatingPostButton({ themeColor = "#8B5CF6", glowColor = "#A78BFA" }: Props) {
  const { open } = useComposer();
  const t = useTranslations("community");
  return (
    <button
      onClick={() => open()}
      aria-label={t("floatingButton.label")}
      className="fixed bottom-24 lg:bottom-8 right-4 lg:right-8 z-40 w-14 h-14 rounded-full flex items-center justify-center text-white shadow-2xl transition-transform hover:scale-110 active:scale-95"
      style={{
        background: `linear-gradient(135deg, ${themeColor}, ${glowColor})`,
        boxShadow: `0 0 30px ${themeColor}80, 0 10px 30px rgba(0,0,0,0.5)`,
      }}
    >
      <Plus className="w-7 h-7" strokeWidth={2.5} />
    </button>
  );
}
