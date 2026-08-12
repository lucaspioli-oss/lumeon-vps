"use client";

import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RankingSpecialTitle } from "@/types";

/** True quando o título merece o tratamento visual "Lenda" (moldura/nome animados). */
export function isLegendTitle(
  title?: RankingSpecialTitle | null
): title is RankingSpecialTitle {
  return !!title && title.rarity === "LEGENDARY";
}

/**
 * Pílula com o título especial exibido ao lado do nome no ranking global.
 * Reaproveitada pelo Podium, RankingRow e card flutuante do usuário atual.
 */
export function SpecialTitleBadge({
  title,
  className,
}: {
  title: RankingSpecialTitle;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-bold whitespace-nowrap text-[10px] px-2 py-0.5 shrink-0",
        title.animationType === "PULSE" && "community-title-pulse",
        className
      )}
      style={{
        color: title.color,
        borderColor: `${title.color}80`,
        backgroundColor: `${title.color}1a`,
      }}
    >
      {title.iconEmoji && <span aria-hidden>{title.iconEmoji}</span>}
      {title.name}
      {title.rarity === "LEGENDARY" && (
        <Sparkles
          className="w-3 h-3 community-sparkle"
          style={{ color: title.glowColor }}
          aria-hidden
        />
      )}
    </span>
  );
}
