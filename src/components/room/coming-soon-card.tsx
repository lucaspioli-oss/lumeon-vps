"use client";

import { useTranslations } from "next-intl";
import { Lock } from "lucide-react";

interface ComingSoonCardProps {
  icon: string;
  title: string;
  description: string;
}

export function ComingSoonCard({ icon, title, description }: ComingSoonCardProps) {
  const t = useTranslations("room");
  return (
    <div className="relative rounded-xl border border-zinc-700/50 bg-zinc-900/50 p-4 opacity-60">
      <div className="flex items-start gap-3">
        <span className="text-2xl">{icon}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-zinc-300">{title}</p>
            <span className="px-1.5 py-0.5 text-[9px] font-bold rounded-full bg-zinc-700/50 text-zinc-400 border border-zinc-600/50 flex items-center gap-0.5">
              <Lock className="w-2.5 h-2.5" />
              {t("comingSoonBadge")}
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">{description}</p>
        </div>
      </div>
    </div>
  );
}
