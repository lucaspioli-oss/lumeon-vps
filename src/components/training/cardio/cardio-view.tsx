"use client";

import { useState, useEffect, useCallback } from "react";
import {} from "lucide-react";
import { useTranslations } from "next-intl";
import { CardioStatsCard } from "./cardio-stats-card";
import { StravaConnectCard } from "./strava-connect-card";
import { ManualCardioForm } from "./manual-cardio-form";
import { CardioHistoryList } from "./cardio-history-list";
import type { CardioSession, CardioStats, StravaStatus } from "@/types/training";
import { DotSpinner } from "@/components/ui/dot-spinner";

export function CardioView() {
  const t = useTranslations("training");
  const [sessions, setSessions] = useState<CardioSession[]>([]);
  const [stats, setStats] = useState<CardioStats | null>(null);
  const [stravaStatus, setStravaStatus] = useState<StravaStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [showManualForm, setShowManualForm] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [sessionsRes, statsRes, stravaRes] = await Promise.all([
        fetch("/api/training/cardio?limit=20"),
        fetch("/api/training/cardio/stats"),
        fetch("/api/strava/status"),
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

      {/* Strava Connection */}
      <StravaConnectCard
        status={stravaStatus}
        onConnect={handleStravaConnect}
        onDisconnect={handleStravaDisconnect}
        onSync={handleStravaSync}
      />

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
