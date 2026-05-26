"use client";

import { useState, useEffect } from "react";
import { Lightbulb, ChevronDown, ChevronUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

export function PlanDetailsCard() {
  const t = useTranslations("training");
  const [isOpen, setIsOpen] = useState(false);
  const [guidelines, setGuidelines] = useState<string[]>([]);
  const [progressionTips, setProgressionTips] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    async function fetchPlanDetails() {
      try {
        const res = await fetch("/api/training/plan/schedule");
        if (res.ok) {
          const data = await res.json();
          setGuidelines(data.guidelines ?? []);
          setProgressionTips(data.progressionTips ?? []);
        }
      } catch {
        // ignore
      } finally {
        setLoaded(true);
      }
    }
    fetchPlanDetails();
  }, []);

  if (!loaded || (guidelines.length === 0 && progressionTips.length === 0)) {
    return null;
  }

  return (
    <div className="bg-white dark:bg-surface-card rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
      <button
        onClick={() => setIsOpen((v) => !v)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left"
      >
        <div className="w-8 h-8 rounded-lg bg-amber-500/15 flex items-center justify-center flex-shrink-0">
          <Lightbulb className="w-4 h-4 text-amber-400" />
        </div>
        <span className="flex-1 text-sm font-semibold text-zinc-200">
          {t("planDetails.title")}
        </span>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-zinc-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-zinc-500" />
        )}
      </button>

      {isOpen && (
        <div className="px-4 pb-4 space-y-4">
          {guidelines.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">
                {t("planDetails.guidelines")}
              </h4>
              <ul className="space-y-1.5">
                {guidelines.map((g, i) => (
                  <li
                    key={i}
                    className="text-xs text-zinc-300 flex gap-2 items-start"
                  >
                    <span className="text-primary-400 mt-0.5 flex-shrink-0">
                      •
                    </span>
                    {g}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {progressionTips.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-2">
                {t("planDetails.progressionTips")}
              </h4>
              <ul className="space-y-1.5">
                {progressionTips.map((t, i) => (
                  <li
                    key={i}
                    className="text-xs text-zinc-300 flex gap-2 items-start"
                  >
                    <span className="text-green-400 mt-0.5 flex-shrink-0">
                      •
                    </span>
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
