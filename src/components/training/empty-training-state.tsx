"use client";

import { Dumbbell, Sparkles, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

interface EmptyTrainingStateProps {
  onCreateManual: () => void;
  onGenerateAI: () => void;
}

export function EmptyTrainingState({
  onCreateManual,
  onGenerateAI,
}: EmptyTrainingStateProps) {
  const t = useTranslations("training");
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="w-20 h-20 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center mb-6">
        <Dumbbell className="w-10 h-10 text-primary-400" />
      </div>

      <h2 className="text-xl font-bold text-zinc-100 mb-2">
        {t("empty.title")}
      </h2>
      <p className="text-sm text-zinc-400 max-w-sm mb-8">
        {t("empty.subtitle")}
      </p>

      <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
        <button
          onClick={onCreateManual}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-medium text-sm transition-all",
            "bg-zinc-800 text-zinc-100 border border-zinc-700",
            "hover:bg-zinc-700 active:scale-[0.98]"
          )}
        >
          <Plus className="w-4 h-4" />
          {t("empty.createManual")}
        </button>

        <button
          onClick={onGenerateAI}
          className={cn(
            "flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-medium text-sm transition-all",
            "bg-primary-600 text-white",
            "hover:bg-primary-700 active:scale-[0.98]",
            "glow-sm"
          )}
        >
          <Sparkles className="w-4 h-4" />
          {t("empty.generateAI")}
        </button>
      </div>
    </div>
  );
}
