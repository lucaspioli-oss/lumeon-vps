"use client";

import { useState, useEffect, useCallback } from "react";
import {} from "lucide-react";
import { TerritoryMap } from "./territory-map";
import { TerritoryLeaderboard } from "./territory-leaderboard";
import { TerritoryStatsBar } from "./territory-stats-bar";
import { TerritoryEmptyState } from "./territory-empty-state";
import type { TerritoryStats, TerritoryLeaderboardEntry } from "@/types/training";
import { DotSpinner } from "@/components/ui/dot-spinner";

export function TerritoryView() {
  const [stats, setStats] = useState<TerritoryStats | null>(null);
  const [leaderboard, setLeaderboard] = useState<TerritoryLeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const fetchData = useCallback(async () => {
    try {
      const [statsRes, lbRes] = await Promise.all([
        fetch("/api/territory/stats"),
        fetch("/api/territory/leaderboard"),
      ]);

      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }
      if (lbRes.ok) {
        const data = await lbRes.json();
        setLeaderboard(data.leaderboard || []);
      }
    } catch (err) {
      console.error("Failed to fetch territory data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <DotSpinner size="md" className="text-primary-400" />
      </div>
    );
  }

  if (!stats || stats.totalHexes === 0) {
    return <TerritoryEmptyState />;
  }

  return (
    <div className="space-y-4">
      {/* Stats Bar */}
      <TerritoryStatsBar
        stats={stats}
        onShowLeaderboard={() => setShowLeaderboard(!showLeaderboard)}
      />

      {/* Leaderboard (toggle) */}
      {showLeaderboard && leaderboard.length > 0 && (
        <TerritoryLeaderboard entries={leaderboard} />
      )}

      {/* Map */}
      <div className="rounded-2xl overflow-hidden border border-zinc-800" style={{ height: "400px" }}>
        <TerritoryMap />
      </div>
    </div>
  );
}
