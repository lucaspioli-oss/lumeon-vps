"use client";

import { Card } from "@/components/ui/card";
import { TrendingUp, Zap, Target } from "lucide-react";

interface StatsInsightCardProps {
  totalXp: number;
  totalCoins: number;
  level: number;
  title: string;
}

export function StatsInsightCard({ totalXp, totalCoins, level, title }: StatsInsightCardProps) {
  return (
    <Card className="p-4 bg-gradient-to-br from-primary-500/10 to-purple-500/10 border-primary-500/20">
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-primary-500" />
          <h3 className="font-semibold text-zinc-100">Seu Progresso</h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-xs text-zinc-400 mb-1">Level</p>
            <p className="text-2xl font-bold text-primary-400">{level}</p>
            <p className="text-xs text-zinc-500 truncate">{title}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-400 mb-1">XP Total</p>
            <p className="text-2xl font-bold text-purple-400">{totalXp.toLocaleString()}</p>
          </div>
        </div>

        <div className="pt-3 border-t border-zinc-700">
          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-400">Moedas</span>
            <span className="text-lg font-semibold text-yellow-400">{totalCoins}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
