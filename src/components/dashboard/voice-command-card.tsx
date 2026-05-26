"use client";

import { Mic, CheckSquare, UtensilsCrossed, DollarSign, Target, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function VoiceCommandCard() {
  const t = useTranslations("dashboard");
  return (
    <Card className="relative overflow-hidden">
      {/* Subtle gradient */}
      <div className="absolute inset-0 bg-gradient-to-br from-primary-600/8 via-transparent to-neon-blue/5 pointer-events-none" />

      <div className="relative p-4">
        <div className="flex items-center gap-4">
          {/* Mic icon */}
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center flex-shrink-0 bg-primary-600/15 border-2 border-primary-500/30 text-primary-400"
            style={{ boxShadow: "0 0 24px rgba(139, 92, 246, 0.12)" }}
          >
            <Mic className="w-6 h-6" />
          </div>

          {/* Text */}
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">{t("voiceCommand.title")}</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {t.rich("voiceCommand.hint", {
                hot: (chunks) => <span className="text-primary-400 font-medium">{chunks}</span>,
              })}
            </p>

            {/* Capability tags */}
            <div className="flex flex-wrap gap-1.5 mt-2">
              {[
                { icon: CheckSquare, label: t("voiceCommand.tagTask"), color: "text-blue-400/60" },
                { icon: Target, label: t("voiceCommand.tagHabit"), color: "text-primary-400/60" },
                { icon: UtensilsCrossed, label: t("voiceCommand.tagMeal"), color: "text-orange-400/60" },
                { icon: DollarSign, label: t("voiceCommand.tagExpense"), color: "text-red-400/60" },
                { icon: MessageCircle, label: t("voiceCommand.tagChat"), color: "text-cyan-400/60" },
              ].map((item) => (
                <span
                  key={item.label}
                  className={cn("flex items-center gap-0.5 text-[10px]", item.color)}
                >
                  <item.icon className="w-2.5 h-2.5" />
                  {item.label}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
