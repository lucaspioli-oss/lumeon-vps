"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import type { RoomRarity } from "@/types";

interface RoomDisplayProps {
  previewUrl: string;
  templateName: string;
  rarity: RoomRarity;
  size?: "small" | "medium" | "large" | "hero" | "showcase";
  variant?: "minimal" | "standard" | "immersive";
  showBadge?: boolean;
  className?: string;
}

const sizeClasses = {
  small: "w-24 h-24 rounded-lg",
  medium: "w-48 h-48 rounded-xl",
  large: "w-full max-w-md aspect-square rounded-2xl",
  hero: "w-full aspect-[16/10] rounded-2xl",
  showcase: "w-full aspect-[16/9] rounded-3xl",
};

const rarityRadialBg: Record<string, string> = {
  common: "bg-zinc-500/5",
  rare: "bg-[radial-gradient(ellipse_at_center,rgba(59,130,246,0.08)_0%,transparent_70%)]",
  epic: "bg-[radial-gradient(ellipse_at_center,rgba(168,85,247,0.12)_0%,transparent_70%)]",
  legendary: "bg-[radial-gradient(ellipse_at_center,rgba(245,158,11,0.12)_0%,transparent_70%)]",
  exclusive: "bg-[radial-gradient(ellipse_at_center,rgba(244,63,94,0.12)_0%,transparent_70%)]",
};

export function RoomDisplay({
  previewUrl,
  templateName,
  rarity,
  size = "medium",
  variant = "standard",
  showBadge = true,
  className,
}: RoomDisplayProps) {
  const tData = useTranslations("data");
  const config = ROOM_RARITY_CONFIG[rarity];
  const urlPath = previewUrl.split("?")[0];
  const isAnimated = urlPath.endsWith(".html");
  const isVideo = urlPath.endsWith(".mp4");
  const isImmersive = variant === "immersive";
  const isHeroOrShowcase = size === "hero" || size === "showcase";
  const isLegendaryPlus = rarity === "legendary" || rarity === "exclusive";
  const isEpicPlus = rarity === "epic" || isLegendaryPlus;

  return (
    <div className={cn("relative", className)}>
      {/* Atmospheric background glow (immersive only) */}
      {isImmersive && (
        <div className={cn(
          "absolute -inset-8 rounded-[2rem] blur-3xl pointer-events-none",
          isEpicPlus && "room-glow-breathe",
          rarityRadialBg[rarity]
        )} />
      )}

      {/* Main frame */}
      <div
        className={cn(
          "relative overflow-hidden border-2",
          sizeClasses[size],
          config.colors.border,
          isHeroOrShowcase && config.colors.glowIntense,
          isLegendaryPlus && isHeroOrShowcase && "room-shine-sweep",
        )}
      >
        {/* Top edge glow line */}
        {isHeroOrShowcase && (
          <div className={cn(
            "absolute top-0 inset-x-0 h-[2px] z-10 bg-gradient-to-r from-transparent to-transparent",
            config.colors.accentLine,
          )} />
        )}

        {/* Content (video, iframe, or img) */}
        {isVideo ? (
          <video
            src={previewUrl}
            autoPlay
            muted
            loop
            playsInline
            className="w-full h-full object-cover"
          />
        ) : isAnimated ? (
          <iframe
            src={previewUrl}
            title={templateName}
            className="w-full h-full border-0"
            style={{ pointerEvents: isImmersive ? "auto" : "none" }}
            scrolling="no"
            allowFullScreen
          />
        ) : (
          <img
            src={previewUrl}
            alt={templateName}
            className="w-full h-full object-cover"
          />
        )}

        {/* Bottom gradient fade (hero/showcase) */}
        {isHeroOrShowcase && (
          <div className="absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#0B0F1A] via-[#0B0F1A]/60 to-transparent pointer-events-none" />
        )}
      </div>

      {/* Rarity badge */}
      {showBadge && (
        <span
          className={cn(
            "absolute -bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 text-[10px] font-bold rounded-full border whitespace-nowrap backdrop-blur-md z-10",
            config.colors.badge
          )}
        >
          {tData(`roomRarity.${rarity}`)}
        </span>
      )}
    </div>
  );
}
