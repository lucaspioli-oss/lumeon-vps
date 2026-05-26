"use client";

import { useState, useEffect } from "react";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import type { ExerciseHistory } from "@/types/training";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";

interface ExerciseHistoryPopoverProps {
  exerciseId: string;
  exerciseName: string;
  isOpen: boolean;
  onClose: () => void;
}

export function ExerciseHistoryPopover({
  exerciseId,
  exerciseName,
  isOpen,
  onClose,
}: ExerciseHistoryPopoverProps) {
  const t = useTranslations("training");
  const intlLocale = useIntlLocale();
  const [history, setHistory] = useState<ExerciseHistory[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    const fetchHistory = async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/training/history?exerciseId=${exerciseId}&limit=3`
        );
        if (res.ok) {
          const data = await res.json();
          setHistory(data.history || []);
        }
      } catch (err) {
        console.error("Failed to fetch exercise history:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchHistory();
  }, [isOpen, exerciseId]);

  if (!isOpen) return null;

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(intlLocale, {
      day: "2-digit",
      month: "2-digit",
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
      <div
        className={cn(
          "bg-surface-elevated rounded-xl border border-zinc-800 w-full max-w-xs p-4",
          "animate-in fade-in zoom-in-95 duration-200"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-bold text-zinc-100 truncate pr-2">
            {exerciseName}
          </h4>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Loading skeleton */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="animate-pulse space-y-1.5">
                <div className="h-3 w-16 bg-zinc-800 rounded" />
                <div className="h-3 w-32 bg-zinc-800 rounded" />
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && history.length === 0 && (
          <p className="text-sm text-zinc-500 text-center py-4">
            {t("exerciseHistory.noHistory")}
          </p>
        )}

        {/* History data */}
        {!loading && history.length > 0 && (
          <div className="space-y-3">
            {history.map((session, idx) => (
              <div key={idx}>
                <p className="text-xs font-semibold text-zinc-400 mb-1">
                  {formatDate(session.date)}
                </p>
                <div className="space-y-0.5">
                  {session.sets.map((set) => (
                    <p key={set.setNumber} className="text-sm text-zinc-300">
                      <span className="text-zinc-500 font-medium">
                        {set.setNumber}.
                      </span>{" "}
                      {set.reps ?? "-"}&times;
                      {set.weightKg != null ? `${set.weightKg}kg` : "-"}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
