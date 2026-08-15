"use client";

import { useState } from "react";
import { HeartPulse, RefreshCw, Watch, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WearableStatus } from "@/types/training";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

/**
 * Card de conexão de wearable — mesmo esqueleto do `strava-connect-card`, com a
 * marca parametrizada. O acento de cor identifica a fonte sem imitar logotipo de
 * terceiro: o vermelho é o da própria Polar; o verde-água ecoa a leitura de recovery
 * do Whoop, que é o que a integração entrega aqui.
 */

export type WearableBrand = "whoop" | "polar";

const BRANDS = {
  whoop: {
    label: "Whoop",
    accent: "#00E5A0",
    Icon: HeartPulse,
    subtitleKey: "cardio.wearable.subtitleWhoop",
  },
  polar: {
    label: "Polar",
    accent: "#E4002B",
    Icon: Watch,
    subtitleKey: "cardio.wearable.subtitlePolar",
  },
} as const;

interface WearableConnectCardProps {
  brand: WearableBrand;
  status: WearableStatus | null;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
}

export function WearableConnectCard({
  brand,
  status,
  onConnect,
  onDisconnect,
  onSync,
}: WearableConnectCardProps) {
  const t = useTranslations("training");
  const tCommon = useTranslations("common");
  const intlLocale = useIntlLocale();
  const [syncing, setSyncing] = useState(false);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);

  const { label, accent, Icon, subtitleKey } = BRANDS[brand];

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSync();
    } finally {
      setSyncing(false);
    }
  };

  if (!status || !status.connected) {
    return (
      <button
        onClick={onConnect}
        className="w-full rounded-2xl border p-4 transition-colors"
        style={{
          backgroundColor: `${accent}1A`,
          borderColor: `${accent}4D`,
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: `${accent}33` }}
          >
            <Icon className="w-5 h-5" style={{ color: accent }} />
          </div>
          <div className="text-left">
            <p className="text-sm font-medium" style={{ color: accent }}>
              {t("cardio.wearable.connect", { brand: label })}
            </p>
            <p className="text-[11px] text-zinc-500">{t(subtitleKey)}</p>
          </div>
        </div>
      </button>
    );
  }

  return (
    <div className="bg-surface-card rounded-2xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: `${accent}33` }}
          >
            <Icon className="w-5 h-5" style={{ color: accent }} />
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-200">{status.athleteName || label}</p>
            <p className="text-[11px] text-zinc-500">
              {status.lastSyncAt
                ? t("cardio.wearable.syncedAt", {
                    date: new Date(status.lastSyncAt).toLocaleDateString(intlLocale, {
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                  })
                : t("cardio.wearable.connected")}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 transition-colors disabled:opacity-50"
            title={t("cardio.wearable.syncTitle")}
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => setShowDisconnectConfirm(true)}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-500 hover:text-red-400 hover:bg-zinc-700 transition-colors"
            title={t("cardio.wearable.disconnectTitle")}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showDisconnectConfirm && (
        <div className="mt-3 pt-3 border-t border-zinc-800">
          <p className="text-xs text-zinc-400 mb-2">
            {t("cardio.wearable.disconnectConfirm", { brand: label })}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setShowDisconnectConfirm(false)}
              className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            >
              {tCommon("cancel")}
            </button>
            <button
              onClick={() => {
                setShowDisconnectConfirm(false);
                onDisconnect();
              }}
              className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-red-600/80 text-white hover:bg-red-600"
            >
              {t("cardio.wearable.disconnect")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
