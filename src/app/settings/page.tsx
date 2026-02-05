"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout";
import { Button, Card, Input } from "@/components/ui";
import { Save } from "lucide-react";
import type { Settings, UserStats } from "@/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [settingsRes, statsRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/stats"),
      ]);
      const settingsData = await settingsRes.json();
      const statsData = await statsRes.json();
      setSettings(settingsData);
      setStats(statsData);
    } catch (error) {
      console.error("Error loading settings:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkInTime: settings.checkInTime,
          checkOutTime: settings.checkOutTime,
        }),
      });
    } catch (error) {
      console.error("Error saving settings:", error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <>
      <Header title="Configurações" />

      <main className="max-w-md mx-auto px-4 py-6 space-y-6">
        {/* Horários do Dia */}
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            Horários do Dia
          </h3>
          <div className="space-y-4">
            <Input
              label="Horário de Check-in"
              type="time"
              value={settings?.checkInTime ?? "06:00"}
              onChange={(e) =>
                setSettings((prev) => prev && { ...prev, checkInTime: e.target.value })
              }
            />
            <Input
              label="Horário de Check-out"
              type="time"
              value={settings?.checkOutTime ?? "22:00"}
              onChange={(e) =>
                setSettings((prev) => prev && { ...prev, checkOutTime: e.target.value })
              }
            />
            <Button onClick={handleSave} disabled={saving} className="w-full gap-2">
              <Save className="w-4 h-4" />
              {saving ? "Salvando..." : "Salvar Horário"}
            </Button>
          </div>
        </Card>

        {/* Stats */}
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-4">
            Suas Estatísticas
          </h3>
          <div className="grid grid-cols-3 gap-4 text-center">
            <div>
              <p className="text-2xl font-bold text-purple-600">{stats?.totalXp ?? 0}</p>
              <p className="text-xs text-zinc-500">XP Total</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-yellow-600">{stats?.totalCoins ?? 0}</p>
              <p className="text-xs text-zinc-500">Moedas</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-orange-600">{stats?.globalStreak ?? 0}</p>
              <p className="text-xs text-zinc-500">Melhor Sequência</p>
            </div>
          </div>
        </Card>

        {/* About */}
        <Card className="p-4">
          <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 mb-2">
            Sobre o LifeQuest Planner
          </h3>
          <p className="text-sm text-zinc-500">
            Um rastreador de hábitos gamificado para ajudá-lo a criar melhores hábitos, um dia de cada vez.
          </p>
          <p className="text-xs text-zinc-400 mt-2">Versão 1.0.0</p>
        </Card>
      </main>
    </>
  );
}
