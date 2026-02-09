"use client";

import { useEffect, useState, useCallback } from "react";
import { Header } from "@/components/layout/header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Save, Droplet, Sparkles, Eye, EyeOff, Flame, Landmark } from "lucide-react";
import { useRouter } from "next/navigation";
import type { Settings, UserStats } from "@/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mealPlanDismissed, setMealPlanDismissed] = useState(false);
  const [macrosDismissed, setMacrosDismissed] = useState(false);
  const [openFinanceEnabled, setOpenFinanceEnabled] = useState(false);
  const router = useRouter();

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
      setMealPlanDismissed(!!settingsData.mealPlanDismissed);
      setMacrosDismissed(!!settingsData.macrosDismissed);
      setOpenFinanceEnabled(!!settingsData.openFinanceEnabled);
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
          waterGoalMl: settings.waterGoalMl,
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

      <main className="max-w-md lg:max-w-2xl mx-auto px-4 lg:px-6 py-6 space-y-6">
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

        {/* Meta de Água */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Droplet className="w-5 h-5 text-cyan-600 dark:text-cyan-400" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              Meta de Consumo de Água
            </h3>
          </div>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-2 block">
                Meta Diária (em litros)
              </label>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0.5"
                  max="10"
                  step="0.5"
                  value={(settings?.waterGoalMl ?? 2500) / 1000}
                  onChange={(e) => {
                    const liters = parseFloat(e.target.value) || 2.5;
                    const ml = Math.round(liters * 1000);
                    setSettings((prev) => prev && { ...prev, waterGoalMl: ml });
                  }}
                  className="flex-1 px-4 py-2 rounded-xl border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
                <span className="text-sm text-zinc-500 font-medium">L / dia</span>
              </div>
              <p className="text-xs text-zinc-500 mt-2">
                Recomendado: 2.0 - 3.0 litros por dia
              </p>
            </div>
            <Button onClick={handleSave} disabled={saving} className="w-full gap-2">
              <Save className="w-4 h-4" />
              {saving ? "Salvando..." : "Salvar Meta"}
            </Button>
          </div>
        </Card>

        {/* Planejamento Alimentar */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              Planejamento Alimentar
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-3">
            {mealPlanDismissed ? (
              <EyeOff className="w-4 h-4 text-zinc-500" />
            ) : (
              <Eye className="w-4 h-4 text-green-500" />
            )}
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              Status: <span className={mealPlanDismissed ? "text-zinc-500" : "text-green-500 font-medium"}>{mealPlanDismissed ? "Oculto" : "Ativo"}</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mb-4">
            {mealPlanDismissed
              ? "O planejamento alimentar inteligente está oculto na página de refeições."
              : "O planejamento alimentar inteligente está visível na página de refeições."}
          </p>
          {mealPlanDismissed && (
            <Button
              onClick={() => {
                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mealPlanDismissed: false }) });
                setMealPlanDismissed(false);
                router.push("/meals");
              }}
              className="w-full gap-2"
            >
              <Sparkles className="w-4 h-4" />
              Ativar Planejamento Alimentar
            </Button>
          )}
        </Card>

        {/* Macros & Calorias */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Flame className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              Macros & Calorias
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-3">
            {macrosDismissed ? (
              <EyeOff className="w-4 h-4 text-zinc-500" />
            ) : (
              <Eye className="w-4 h-4 text-green-500" />
            )}
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              Status: <span className={macrosDismissed ? "text-zinc-500" : "text-green-500 font-medium"}>{macrosDismissed ? "Oculto" : "Ativo"}</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mb-4">
            {macrosDismissed
              ? "O acompanhamento de macros e calorias está oculto na página de refeições."
              : "O acompanhamento de macros e calorias está visível na página de refeições."}
          </p>
          {macrosDismissed && (
            <Button
              onClick={() => {
                fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ macrosDismissed: false }) });
                setMacrosDismissed(false);
                router.push("/meals");
              }}
              className="w-full gap-2"
            >
              <Flame className="w-4 h-4" />
              Ativar Macros & Calorias
            </Button>
          )}
        </Card>

        {/* Open Finance */}
        <Card className="p-4">
          <div className="flex items-center gap-2 mb-4">
            <Landmark className="w-5 h-5 text-primary-500" />
            <h3 className="font-semibold text-zinc-900 dark:text-zinc-100">
              Open Finance
            </h3>
          </div>
          <div className="flex items-center gap-2 mb-3">
            {openFinanceEnabled ? (
              <Eye className="w-4 h-4 text-green-500" />
            ) : (
              <EyeOff className="w-4 h-4 text-zinc-500" />
            )}
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              Status: <span className={openFinanceEnabled ? "text-green-500 font-medium" : "text-zinc-500"}>{openFinanceEnabled ? "Ativo" : "Desativado"}</span>
            </span>
          </div>
          <p className="text-xs text-zinc-500 mb-4">
            {openFinanceEnabled
              ? "Suas contas bancárias estão conectadas. Gerencie na página de Finanças."
              : "Conecte suas contas bancárias para importar transações automaticamente via Open Finance."}
          </p>
          <Button
            onClick={() => {
              const newValue = !openFinanceEnabled;
              fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ openFinanceEnabled: newValue }) });
              setOpenFinanceEnabled(newValue);
              if (newValue) router.push("/finance");
            }}
            variant={openFinanceEnabled ? "secondary" : "primary"}
            className="w-full gap-2"
          >
            <Landmark className="w-4 h-4" />
            {openFinanceEnabled ? "Desativar Open Finance" : "Ativar Open Finance"}
          </Button>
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
