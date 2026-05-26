"use client";

import { useTranslations } from "next-intl";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Check, Clock } from "lucide-react";
import type { HabitWithProgress } from "@/types";

interface MedicineChecklistCardProps {
  medicines: HabitWithProgress[];
  onToggle: (habitId: string, action: "increment" | "undo") => void;
  disabled?: boolean;
}

export function MedicineChecklistCard({ medicines, onToggle, disabled }: MedicineChecklistCardProps) {
  const t = useTranslations("meals");
  if (medicines.length === 0) return null;

  const allDone = medicines.every((m) => m.completedToday);
  const doneCount = medicines.filter((m) => m.completedToday).length;

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/30">
        <div className="flex items-center gap-2.5">
          <span className="text-xl">💊</span>
          <h3 className="font-semibold text-zinc-800 dark:text-zinc-100 text-sm">{t("medicine.title")}</h3>
        </div>
        <span className={cn(
          "text-xs font-bold px-2.5 py-1 rounded-full",
          allDone
            ? "bg-green-900/30 text-green-400"
            : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400"
        )}>
          {allDone ? t("medicine.allDone") : `${doneCount}/${medicines.length}`}
        </span>
      </div>

      {/* Medicine list */}
      <div className="divide-y divide-zinc-800/20">
        {medicines.map((med) => {
          const freq = med.dailyFrequency ?? 1;
          const count = med.completionCountToday ?? 0;
          const isDone = med.completedToday;

          return (
            <div key={med.id} className="flex items-center justify-between px-5 py-3">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <span className="text-base flex-shrink-0">{med.icon}</span>
                <span className={cn(
                  "text-sm truncate transition-colors",
                  isDone ? "text-green-400" : "text-zinc-600 dark:text-zinc-300"
                )}>
                  {med.name}
                </span>
                {med.time && (
                  <span className="flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-zinc-800/60 flex-shrink-0">
                    <Clock className="w-3 h-3 text-zinc-500" />
                    <span className="text-[11px] text-zinc-500">{med.time}</span>
                  </span>
                )}
              </div>

              {/* Dose circles */}
              <div className="flex items-center gap-1.5 flex-shrink-0">
                {Array.from({ length: freq }, (_, i) => {
                  const filled = i < count;
                  return (
                    <button
                      key={i}
                      onClick={() => onToggle(med.id, filled ? "undo" : "increment")}
                      disabled={disabled || (filled && i < count - 1)}
                      className={cn(
                        "w-7 h-7 rounded-full flex items-center justify-center transition-all duration-200",
                        filled
                          ? "bg-green-500 text-white shadow-[0_0_8px_rgba(34,197,94,0.3)]"
                          : "bg-zinc-100 dark:bg-zinc-800 ring-1 ring-zinc-700 hover:ring-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700",
                        disabled && "opacity-50 cursor-not-allowed"
                      )}
                    >
                      {filled && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
