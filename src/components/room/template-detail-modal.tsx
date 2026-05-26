"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { X, Coins, Lock, ShoppingCart, Check, Shield } from "lucide-react";
import type { RoomRarity } from "@/types";

interface TemplateDetailModalProps {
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
  onPurchase: () => void;
  onSelect: () => void;
  onClose: () => void;
  purchasing?: boolean;
}

export function TemplateDetailModal({
  template,
  owned,
  isActive,
  userCoins,
  userLevel,
  onPurchase,
  onSelect,
  onClose,
  purchasing,
}: TemplateDetailModalProps) {
  const t = useTranslations("room");
  const tData = useTranslations("data");
  const rarity = template.rarity as RoomRarity;
  const config = ROOM_RARITY_CONFIG[rarity];
  const canAfford = userCoins >= template.priceCoins;
  const meetsLevel = userLevel >= template.requiredLevel;
  const canBuy = canAfford && meetsLevel && !owned;
  const isAnimated = template.previewUrl.endsWith(".html");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl border border-zinc-200 dark:border-zinc-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Preview grande */}
        <div className={cn(
          "relative w-full aspect-[4/3] overflow-hidden border-b-2",
          config.colors.border,
        )}>
          {isAnimated ? (
            <iframe
              src={template.previewUrl}
              title={template.name}
              className="w-full h-full border-0 pointer-events-none"
              scrolling="no"
            />
          ) : (
            <img
              src={template.previewUrl}
              alt={template.name}
              className="w-full h-full object-cover"
            />
          )}

          {/* Gradient bottom */}
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-surface-card via-surface-card/60 to-transparent pointer-events-none" />

          {/* Close button */}
          <button
            onClick={onClose}
            className="absolute top-3 right-3 p-2 rounded-full bg-black/50 backdrop-blur-md border border-white/10 hover:bg-black/70 transition-colors z-10"
          >
            <X className="w-4 h-4 text-zinc-300" />
          </button>

          {/* Rarity badge */}
          <span className={cn(
            "absolute top-3 left-3 px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full border backdrop-blur-md z-10",
            config.colors.badge
          )}>
            {tData(`roomRarity.${rarity}`)}
          </span>

          {/* Name overlay */}
          <div className="absolute bottom-3 left-4 right-4 z-10">
            <h2 className="text-xl font-bold text-zinc-800 dark:text-zinc-100">{template.name}</h2>
          </div>
        </div>

        {/* Info */}
        <div className="px-4 py-4 space-y-4">
          {/* Description */}
          {template.description && (
            <p className="text-sm text-zinc-400 leading-relaxed">
              {template.description}
            </p>
          )}

          {/* Requirements */}
          <div className="bg-zinc-100 dark:bg-zinc-900/50 rounded-xl p-3 space-y-2.5">
            {/* Level requirement */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Shield className="w-4 h-4" />
                <span>{t("requiredLevel")}</span>
              </div>
              <span className={cn(
                "text-sm font-bold",
                meetsLevel ? "text-green-400" : "text-red-400"
              )}>
                {t("levelLabel", { level: template.requiredLevel })}
                {!meetsLevel && (
                  <span className="text-xs font-normal text-zinc-500 ml-1">{t("youLevel", { level: userLevel })}</span>
                )}
              </span>
            </div>

            {/* Price */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm text-zinc-400">
                <Coins className="w-4 h-4" />
                <span>{t("price")}</span>
              </div>
              {template.priceCoins === 0 ? (
                <span className="text-sm font-bold text-green-400">{t("free")}</span>
              ) : (
                <span className={cn(
                  "flex items-center gap-1 text-sm font-bold",
                  canAfford ? "text-amber-400" : "text-red-400"
                )}>
                  {template.priceCoins} <Coins className="w-3.5 h-3.5" />
                  {!canAfford && (
                    <span className="text-xs font-normal text-zinc-500 ml-1">{t("youCoins", { coins: userCoins })}</span>
                  )}
                </span>
              )}
            </div>
          </div>

          {/* Action button */}
          {isActive ? (
            <button
              disabled
              className="w-full py-3 text-sm font-semibold rounded-xl bg-primary-500/20 text-primary-300 cursor-default flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              {t("equipped")}
            </button>
          ) : owned ? (
            <button
              onClick={onSelect}
              className="w-full py-3 text-sm font-semibold rounded-xl bg-primary-600 hover:bg-primary-500 text-white transition-colors"
            >
              {t("equip")}
            </button>
          ) : !meetsLevel ? (
            <button
              disabled
              className="w-full py-3 text-sm font-semibold rounded-xl bg-zinc-800 text-zinc-500 cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {t("levelRequired", { level: template.requiredLevel })}
            </button>
          ) : !canAfford ? (
            <button
              disabled
              className="w-full py-3 text-sm font-semibold rounded-xl bg-zinc-800 text-zinc-500 cursor-not-allowed flex items-center justify-center gap-2"
            >
              <Coins className="w-4 h-4" />
              {t("insufficientCoins")}
            </button>
          ) : (
            <button
              onClick={onPurchase}
              disabled={purchasing}
              className="w-full py-3 text-sm font-semibold rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 transition-colors flex items-center justify-center gap-2"
            >
              {purchasing ? (
                t("buying")
              ) : template.priceCoins === 0 ? (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  {t("getFree")}
                </>
              ) : (
                <>
                  <ShoppingCart className="w-4 h-4" />
                  {t("buyFor", { price: template.priceCoins })} <Coins className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
