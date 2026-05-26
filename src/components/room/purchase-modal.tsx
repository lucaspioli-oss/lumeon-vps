"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { X, Coins, AlertTriangle } from "lucide-react";
import type { RoomRarity } from "@/types";

interface PurchaseModalProps {
  template: {
    id: string;
    name: string;
    rarity: string;
    priceCoins: number;
    previewUrl: string;
  };
  userCoins: number;
  onConfirm: () => void;
  onClose: () => void;
  loading?: boolean;
}

export function PurchaseModal({
  template,
  userCoins,
  onConfirm,
  onClose,
  loading,
}: PurchaseModalProps) {
  const t = useTranslations("room");
  const tData = useTranslations("data");
  const rarity = template.rarity as RoomRarity;
  const config = ROOM_RARITY_CONFIG[rarity];
  const remainingCoins = userCoins - template.priceCoins;
  const canAfford = remainingCoins >= 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-sm shadow-xl border border-zinc-200 dark:border-zinc-800">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h3 className="text-base font-bold text-zinc-800 dark:text-zinc-100">
            {t("purchase.title")}
          </h3>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Preview */}
          <div className="flex justify-center">
            <div
              className={cn(
                "w-40 h-40 rounded-xl overflow-hidden border-2 shadow-lg",
                config.colors.border,
                config.colors.glow
              )}
            >
              <img
                src={template.previewUrl}
                alt={template.name}
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="text-center">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
              {template.name}
            </p>
            <span
              className={cn(
                "inline-block mt-1 px-2 py-0.5 text-[10px] font-bold rounded-full border",
                config.colors.badge
              )}
            >
              {tData(`roomRarity.${rarity}`)}
            </span>
          </div>

          {/* Price breakdown */}
          <div className="bg-zinc-50 dark:bg-zinc-900/50 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">{t("price")}</span>
              {template.priceCoins === 0 ? (
                <span className="font-semibold text-green-400">{t("free")}</span>
              ) : (
                <span className="flex items-center gap-1 font-semibold text-amber-400">
                  {template.priceCoins} <Coins className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">{t("purchase.currentBalance")}</span>
              <span className="flex items-center gap-1 font-medium text-zinc-300">
                {userCoins} <Coins className="w-3.5 h-3.5" />
              </span>
            </div>
            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-2 flex items-center justify-between text-sm">
              <span className="text-zinc-500">{t("purchase.balanceAfter")}</span>
              <span
                className={cn(
                  "flex items-center gap-1 font-semibold",
                  canAfford ? "text-green-400" : "text-red-400"
                )}
              >
                {remainingCoins} <Coins className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          {!canAfford && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/20">
              <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
              <p className="text-xs text-red-300">
                {t("purchase.insufficientWarning")}
              </p>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-2 px-4 py-3 border-t border-zinc-200 dark:border-zinc-800">
          <button
            onClick={onClose}
            className="flex-1 py-2 text-sm font-medium rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            {t("purchase.cancel")}
          </button>
          <button
            onClick={onConfirm}
            disabled={!canAfford || loading}
            className={cn(
              "flex-1 py-2 text-sm font-medium rounded-lg transition-colors",
              canAfford
                ? "bg-primary-600 hover:bg-primary-500 text-white"
                : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
            )}
          >
            {loading ? t("buying") : t("purchase.confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
