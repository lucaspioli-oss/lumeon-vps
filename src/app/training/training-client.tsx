"use client";

import { Dumbbell } from "lucide-react";
import { useTranslations } from "next-intl";
import { GymView } from "@/components/training/gym-view";

export default function TrainingClient() {
  const t = useTranslations("training");
  return (
    <div className="min-h-screen bg-surface-base pb-24">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-surface-base/95 backdrop-blur border-b border-zinc-800">
        <div className="max-w-4xl mx-auto px-4 pt-4 pb-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-5 h-5 text-primary-400" />
            <h1 className="text-lg font-bold text-zinc-100">{t("pageTitle")}</h1>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        <GymView />
      </div>
    </div>
  );
}
