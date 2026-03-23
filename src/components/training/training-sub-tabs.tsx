"use client";

import { Dumbbell } from "lucide-react";
import type { TrainingSubTab } from "@/types/training";

interface TrainingSubTabsProps {
  activeTab: TrainingSubTab;
  onTabChange: (tab: TrainingSubTab) => void;
}

const TABS: Array<{ id: TrainingSubTab; label: string; icon: React.ReactNode }> = [
  { id: "musculacao", label: "Musculação", icon: <Dumbbell className="w-4 h-4" /> },
  { id: "cardio", label: "Cardio", icon: <span className="text-sm">🏃</span> },
];

export function TrainingSubTabs({ activeTab, onTabChange }: TrainingSubTabsProps) {
  return (
    <div className="flex gap-1 p-1 rounded-xl bg-zinc-900/80 border border-zinc-800">
      {TABS.map((tab) => {
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
              isActive
                ? "bg-primary-500/20 text-primary-400 shadow-sm"
                : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
