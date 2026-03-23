"use client";

import { useState } from "react";
import { BadgeUnlockModal } from "@/components/ui/badge-unlock-modal";
import { LevelUpModal } from "@/components/ui/level-up-modal";
import type { BadgeDefinition } from "@/types";

const TEST_BADGES: BadgeDefinition[] = [
  { id: "test_comum", name: "Primeiro Check-in", icon: "☀️", description: "Faça seu primeiro check-in", category: "primeiros_passos", rarity: "comum", criteriaType: "first_checkin" },
  { id: "test_raro", name: "Chama", icon: "🔥", description: "7 dias de sequência", category: "streaks", rarity: "raro", criteriaType: "streak_days", criteriaValue: 7 },
  { id: "test_epico", name: "Incêndio", icon: "🌋", description: "30 dias de sequência", category: "streaks", rarity: "epico", criteriaType: "streak_days", criteriaValue: 30 },
  { id: "test_lendario", name: "Fênix", icon: "🐦‍🔥", description: "100 dias de sequência", category: "streaks", rarity: "lendario", criteriaType: "streak_days", criteriaValue: 100 },
];

const RARITY_STYLES: Record<string, string> = {
  comum: "bg-zinc-700 hover:bg-zinc-600 text-zinc-200",
  raro: "bg-blue-600 hover:bg-blue-500 text-white",
  epico: "bg-purple-600 hover:bg-purple-500 text-white",
  lendario: "bg-yellow-600 hover:bg-yellow-500 text-white",
};

export default function TestBadgesPage() {
  const [activeBadge, setActiveBadge] = useState<BadgeDefinition | null>(null);
  const [showLevelUp, setShowLevelUp] = useState(false);

  return (
    <div className="min-h-screen bg-surface-base flex flex-col items-center justify-center gap-6 p-8">
      <h1 className="text-2xl font-bold text-zinc-100 mb-4">Teste de Modais</h1>

      <div>
        <p className="text-zinc-400 text-sm mb-3 text-center">Conquistas (badge unlock)</p>
        <div className="flex flex-wrap gap-4 justify-center">
          {TEST_BADGES.map((badge) => (
            <button
              key={badge.id}
              onClick={() => setActiveBadge(badge)}
              className={`px-6 py-4 rounded-xl font-semibold text-lg transition-colors ${RARITY_STYLES[badge.rarity]}`}
            >
              {badge.icon} {badge.rarity.charAt(0).toUpperCase() + badge.rarity.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        <p className="text-zinc-400 text-sm mb-3 text-center">Level Up</p>
        <button
          onClick={() => setShowLevelUp(true)}
          className="px-8 py-4 rounded-xl font-semibold text-lg bg-gradient-to-r from-primary-600 to-neon-blue text-white hover:from-primary-500 hover:to-cyan-400 transition-colors"
        >
          🏆 Level Up (Nível 5)
        </button>
      </div>

      <BadgeUnlockModal
        isOpen={!!activeBadge}
        badge={activeBadge}
        onClose={() => setActiveBadge(null)}
      />
      <LevelUpModal
        isOpen={showLevelUp}
        level={5}
        title="Consistente"
        onClose={() => setShowLevelUp(false)}
      />
    </div>
  );
}
