"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { Coins, Check, Lock, Shield } from "lucide-react";
import type { RoomRarity } from "@/types";

interface RoomTemplateCardProps {
  template: {
    id: string;
    name: string;
    description: string | null;
    rarity: string;
    priceCoins: number;
    requiredLevel: number;
    previewUrl: string;
    thumbnailUrl: string | null;
  };
  owned: boolean;
  isActive: boolean;
  userCoins: number;
  userLevel: number;
  onPress: () => void;
  onSelect: (templateId: string) => void;
}

export function RoomTemplateCard({
  template,
  owned,
  isActive,
  userCoins,
  userLevel,
  onPress,
  onSelect,
}: RoomTemplateCardProps) {
  const t = useTranslations("room");
  const tData = useTranslations("data");
  const rarity = template.rarity as RoomRarity;
  const config = ROOM_RARITY_CONFIG[rarity];
  const canAfford = userCoins >= template.priceCoins;
  const meetsLevel = userLevel >= template.requiredLevel;

  return (
    <div
      onClick={onPress}
      className={cn(
        "relative rounded-xl overflow-hidden border transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]",
        isActive
          ? "border-primary-500/50 ring-2 ring-primary-500/30"
          : config.colors.border,
        "bg-white dark:bg-surface-card"
      )}
    >
      {/* Preview image */}
      <div className="aspect-square overflow-hidden bg-zinc-100 dark:bg-zinc-900">
        <img
          src={template.thumbnailUrl || template.previewUrl}
          alt={template.name}
          className="w-full h-full object-cover"
        />

        {/* Lock overlay for level-locked */}
        {!owned && !meetsLevel && (
          <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
            <div className="flex flex-col items-center gap-1">
              <Lock className="w-5 h-5 text-zinc-400" />
              <span className="text-[10px] font-bold text-zinc-400">{t("levelShort", { level: template.requiredLevel })}</span>
            </div>
          </div>
        )}
      </div>

      {/* Info */}
      <div className="p-2.5">
        <div className="flex items-center gap-1.5 mb-1">
          <span
            className={cn(
              "px-1.5 py-0.5 text-[9px] font-bold rounded-full border",
              config.colors.badge
            )}
          >
            {tData(`roomRarity.${rarity}`)}
          </span>
          {isActive && (
            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-primary-500/20 text-primary-300 border border-primary-500/30">
              {t("equipped")}
            </span>
          )}
        </div>

        <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 truncate">
          {template.name}
        </p>

        {/* Requirements row */}
        <div className="mt-1.5 flex items-center gap-2 text-[11px]">
          {/* Level */}
          <span className={cn(
            "flex items-center gap-0.5",
            meetsLevel || owned ? "text-zinc-500" : "text-red-400"
          )}>
            <Shield className="w-3 h-3" />
            {t("levelShort", { level: template.requiredLevel })}
          </span>

          {/* Price */}
          {!owned && (
            template.priceCoins === 0 ? (
              <span className="text-green-400 font-semibold">{t("free")}</span>
            ) : (
              <span className={cn(
                "flex items-center gap-0.5 font-semibold",
                canAfford ? "text-amber-400" : "text-red-400"
              )}>
                {template.priceCoins} <Coins className="w-3 h-3" />
              </span>
            )
          )}

          {owned && !isActive && (
            <span className="text-zinc-500 font-medium">{t("inCollection")}</span>
          )}
        </div>
      </div>
    </div>
  );
}
