"use client";

import { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import type { StravaStatus } from "@/types/training";

interface StravaConnectCardProps {
  status: StravaStatus | null;
  onConnect: () => void;
  onDisconnect: () => void;
  onSync: () => void;
}

export function StravaConnectCard({ status, onConnect, onDisconnect, onSync }: StravaConnectCardProps) {
  const [syncing, setSyncing] = useState(false);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);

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
        className="w-full bg-[#FC4C02]/10 border border-[#FC4C02]/30 rounded-2xl p-4 hover:bg-[#FC4C02]/15 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FC4C02]/20 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FC4C02]" fill="currentColor">
              <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
            </svg>
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-[#FC4C02]">Conectar Strava</p>
            <p className="text-[11px] text-zinc-500">Sincronize suas atividades automaticamente</p>
          </div>
        </div>
      </button>
    );
  }

  return (
    <div className="bg-surface-card rounded-2xl border border-zinc-800 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FC4C02]/20 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-5 h-5 text-[#FC4C02]" fill="currentColor">
              <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169" />
            </svg>
          </div>
          <div>
            <p className="text-sm font-medium text-zinc-200">
              {status.athleteName || "Strava"}
            </p>
            <p className="text-[11px] text-zinc-500">
              {status.lastSyncAt
                ? `Sincronizado ${new Date(status.lastSyncAt).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}`
                : "Conectado"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleSync}
            disabled={syncing}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700 transition-colors disabled:opacity-50"
            title="Sincronizar"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
          </button>
          <button
            onClick={() => setShowDisconnectConfirm(true)}
            className="p-2 rounded-lg bg-zinc-800 text-zinc-500 hover:text-red-400 hover:bg-zinc-700 transition-colors"
            title="Desconectar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Disconnect confirm */}
      {showDisconnectConfirm && (
        <div className="mt-3 pt-3 border-t border-zinc-800">
          <p className="text-xs text-zinc-400 mb-2">Desconectar o Strava?</p>
          <div className="flex gap-2">
            <button
              onClick={() => setShowDisconnectConfirm(false)}
              className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-zinc-800 text-zinc-300 hover:bg-zinc-700"
            >
              Cancelar
            </button>
            <button
              onClick={() => {
                setShowDisconnectConfirm(false);
                onDisconnect();
              }}
              className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-red-600/80 text-white hover:bg-red-600"
            >
              Desconectar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
