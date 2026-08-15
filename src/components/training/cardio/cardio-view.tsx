"use client";

import { useState, useEffect, useCallback } from "react";
import {} from "lucide-react";
import { useTranslations } from "next-intl";
import { CardioStatsCard } from "./cardio-stats-card";
import { StravaConnectCard } from "./strava-connect-card";
import { WearableConnectCard, type WearableBrand } from "./wearable-connect-card";
import { ManualCardioForm } from "./manual-cardio-form";
import { CardioHistoryList } from "./cardio-history-list";
import type { CardioSession, CardioStats, StravaStatus, WearableStatus } from "@/types/training";
import { DotSpinner } from "@/components/ui/dot-spinner";

export function CardioView() {
  const t = useTranslations("training");
  const [sessions, setSessions] = useState<CardioSession[]>([]);
  const [stats, setStats] = useState<CardioStats | null>(null);
  const [stravaStatus, setStravaStatus] = useState<StravaStatus | null>(null);
  const [wearables, setWearables] = useState<Record<WearableBrand, WearableStatus | null>>({
    whoop: null,
    polar: null,
  });
  const [loading, setLoading] = useState(true);
  const [showManualForm, setShowManualForm] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [sessionsRes, statsRes, stravaRes, whoopRes, polarRes] = await Promise.all([
        fetch("/api/training/cardio?limit=20"),
        fetch("/api/training/cardio/stats"),
        fetch("/api/strava/status"),
        fetch("/api/whoop/status"),
        fetch("/api/polar/status"),
      ]);

      if (sessionsRes.ok) {
        const data = await sessionsRes.json();
        setSessions(data.sessions || []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (stravaRes.ok) {
        const data = await stravaRes.json();
        setStravaStatus(data);
      }

      const [whoop, polar] = await Promise.all([
        whoopRes.ok ? (whoopRes.json() as Promise<WearableStatus>) : null,
        polarRes.ok ? (polarRes.json() as Promise<WearableStatus>) : null,
      ]);
      setWearables({ whoop, polar });
    } catch (err) {
      console.error("Failed to fetch cardio data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleStravaConnect = async () => {
    try {
      const res = await fetch("/api/strava/connect");
      if (res.ok) {
        const data = await res.json();
        window.location.href = data.url;
      }
    } catch (err) {
      console.error("Strava connect error:", err);
    }
  };

  const handleStravaDisconnect = async () => {
    try {
      const res = await fetch("/api/strava/disconnect", { method: "POST" });
      if (res.ok) {
        setStravaStatus({ connected: false });
      }
    } catch (err) {
      console.error("Strava disconnect error:", err);
    }
  };

  const handleStravaSync = async () => {
    try {
      await fetch("/api/strava/sync", { method: "POST" });
      fetchData();
    } catch (err) {
      console.error("Strava sync error:", err);
    }
  };

  const handleWearableConnect = async (brand: WearableBrand) => {
    try {
      const res = await fetch(`/api/${brand}/connect`);
      if (res.ok) {
        const data = await res.json();
        window.location.href = data.url;
      }
    } catch (err) {
      console.error(`${brand} connect error:`, err);
    }
  };

  const handleWearableDisconnect = async (brand: WearableBrand) => {
    try {
      const res = await fetch(`/api/${brand}/disconnect`, { method: "POST" });
      if (res.ok) {
        setWearables((prev) => ({
          ...prev,
          [brand]: {
            connected: false,
            athleteName: null,
            profileImageUrl: null,
            lastSyncAt: null,
            configured: prev[brand]?.configured ?? false,
          },
        }));
      }
    } catch (err) {
      console.error(`${brand} disconnect error:`, err);
    }
  };

  const handleWearableSync = async (brand: WearableBrand) => {
    try {
      await fetch(`/api/${brand}/sync`, { method: "POST" });
      fetchData();
    } catch (err) {
      console.error(`${brand} sync error:`, err);
    }
  };

  const handleManualSave = () => {
    setShowManualForm(false);
    fetchData();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <DotSpinner size="md" className="text-primary-400" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      {stats && <CardioStatsCard stats={stats} />}

      {/* Wearables — sono, recovery e HRV, que é o que alimenta a correlação.
          Cada card só aparece quando a marca tem credencial no ambiente (ou quando o
          usuário já está conectado, para poder desconectar). */}
      {(["whoop", "polar"] as const)
        .filter((brand) => wearables[brand]?.configured || wearables[brand]?.connected)
        .map((brand) => (
          <WearableConnectCard
            key={brand}
            brand={brand}
            status={wearables[brand]}
            onConnect={() => handleWearableConnect(brand)}
            onDisconnect={() => handleWearableDisconnect(brand)}
            onSync={() => handleWearableSync(brand)}
          />
        ))}

      {/* Strava — só aparece se ainda houver credencial no ambiente. A integração
          nativa foi retirada (cobrança para criar o app); quem já conectou antes
          continua enxergando o card para poder desconectar. */}
      {(stravaStatus?.configured || stravaStatus?.connected) && (
        <StravaConnectCard
          status={stravaStatus}
          onConnect={handleStravaConnect}
          onDisconnect={handleStravaDisconnect}
          onSync={handleStravaSync}
        />
      )}

      {/* Manual Session Button */}
      <button
        onClick={() => setShowManualForm(true)}
        className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-zinc-700 text-zinc-400 text-sm hover:bg-zinc-800/50 transition-colors"
      >
        <span className="text-base">🏃</span>
        {t("cardio.logManualRun")}
      </button>

      {/* Session History */}
      {sessions.length > 0 && (
        <CardioHistoryList sessions={sessions} />
      )}

      {sessions.length === 0 && !loading && (
        <div className="text-center py-12">
          <p className="text-4xl mb-3">🏃</p>
          <p className="text-zinc-400 text-sm">
            {t("cardio.noActivities")}
          </p>
          <p className="text-zinc-500 text-xs mt-1">
            {t("cardio.connectOrLog")}
          </p>
        </div>
      )}

      {/* Manual Form Modal */}
      {showManualForm && (
        <ManualCardioForm
          onClose={() => setShowManualForm(false)}
          onSave={handleManualSave}
        />
      )}
    </div>
  );
}
