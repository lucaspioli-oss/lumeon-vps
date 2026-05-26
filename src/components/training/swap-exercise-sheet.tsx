"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { X, Search, ArrowLeftRight, Dumbbell } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { MUSCLE_GROUP_LABELS } from "@/types/training";

interface ExerciseOption {
  id: string;
  name: string;
  muscleGroup: string;
  equipment?: string;
}

interface SwapExerciseSheetProps {
  isOpen: boolean;
  onClose: () => void;
  currentExerciseName: string;
  muscleGroup: string;
  substitutions: string[];
  onSwap: (exerciseId: string, exerciseName: string, muscleGroup: string) => void;
}

export function SwapExerciseSheet({
  isOpen,
  onClose,
  currentExerciseName,
  muscleGroup,
  substitutions,
  onSwap,
}: SwapExerciseSheetProps) {
  const t = useTranslations("training");
  const [suggestions, setSuggestions] = useState<ExerciseOption[]>([]);
  const [searchResults, setSearchResults] = useState<ExerciseOption[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [searching, setSearching] = useState(false);
  const [visible, setVisible] = useState(false);
  const searchTimeout = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Animate in
  useEffect(() => {
    if (isOpen) {
      requestAnimationFrame(() => setVisible(true));
    } else {
      setVisible(false);
    }
  }, [isOpen]);

  // Fetch suggestions from substitution names
  useEffect(() => {
    if (!isOpen || substitutions.length === 0) {
      setSuggestions([]);
      return;
    }

    setLoadingSuggestions(true);
    fetch("/api/training/exercises/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ exerciseNames: substitutions, limit: 10 }),
    })
      .then((res) => res.json())
      .then((data) => {
        setSuggestions(data.exercises || []);
      })
      .catch(() => setSuggestions([]))
      .finally(() => setLoadingSuggestions(false));
  }, [isOpen, substitutions]);

  // Reset on close
  useEffect(() => {
    if (!isOpen) {
      setSearchQuery("");
      setSearchResults([]);
      setSuggestions([]);
    }
  }, [isOpen]);

  const handleSearch = useCallback(
    (query: string) => {
      setSearchQuery(query);

      if (searchTimeout.current) {
        clearTimeout(searchTimeout.current);
      }

      if (query.trim().length < 2) {
        setSearchResults([]);
        setSearching(false);
        return;
      }

      setSearching(true);
      searchTimeout.current = setTimeout(async () => {
        try {
          const res = await fetch("/api/training/exercises/search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ query: query.trim(), limit: 15 }),
          });
          const data = await res.json();
          setSearchResults(data.exercises || []);
        } catch {
          setSearchResults([]);
        } finally {
          setSearching(false);
        }
      }, 300);
    },
    []
  );

  const handleSelect = (exercise: ExerciseOption) => {
    onSwap(exercise.id, exercise.name, exercise.muscleGroup);
    onClose();
  };

  const handleClose = () => {
    setVisible(false);
    setTimeout(onClose, 200);
  };

  if (!isOpen) return null;

  const renderExerciseItem = (exercise: ExerciseOption) => {
    const label = MUSCLE_GROUP_LABELS[exercise.muscleGroup]
      ? t(`muscleGroups.${exercise.muscleGroup}`)
      : exercise.muscleGroup;
    return (
      <button
        key={exercise.id}
        onClick={() => handleSelect(exercise)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-zinc-800/60 active:bg-zinc-700/60 transition-colors rounded-xl"
      >
        <div className="w-8 h-8 rounded-lg bg-primary-500/10 border border-primary-500/20 flex items-center justify-center flex-shrink-0">
          <Dumbbell className="w-4 h-4 text-primary-400" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-zinc-100 truncate">
            {exercise.name}
          </p>
          <p className="text-xs text-zinc-500">{label}</p>
        </div>
        <ArrowLeftRight className="w-4 h-4 text-zinc-600 flex-shrink-0" />
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50">
      {/* Backdrop */}
      <div
        className={cn(
          "absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-200",
          visible ? "opacity-100" : "opacity-0"
        )}
        onClick={handleClose}
      />

      {/* Sheet */}
      <div
        className={cn(
          "absolute bottom-0 left-0 right-0 bg-surface-card border-t border-zinc-800 rounded-t-2xl transition-transform duration-200 ease-out",
          "max-h-[85vh] flex flex-col",
          visible ? "translate-y-0" : "translate-y-full"
        )}
      >
        {/* Handle */}
        <div className="flex justify-center pt-3 pb-1">
          <div className="w-10 h-1 rounded-full bg-zinc-700" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-4 pb-3">
          <div className="flex-1 min-w-0">
            <h3 className="text-base font-bold text-zinc-100">
              {t("swapSheet.title")}
            </h3>
            <p className="text-xs text-zinc-500 truncate mt-0.5">
              {currentExerciseName}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search input */}
        <div className="px-4 pb-3">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
            <input
              ref={inputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder={t("swapSheet.searchPlaceholder")}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-800/80 border border-zinc-700 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-primary-500/50 focus:ring-1 focus:ring-primary-500/20 transition-colors"
            />
            {searching && (
              <DotSpinner size="sm" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            )}
          </div>
        </div>

        {/* Content — scrollable */}
        <div className="flex-1 overflow-y-auto px-2 pb-6">
          {/* Search results */}
          {searchQuery.trim().length >= 2 && (
            <div className="mb-4">
              <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider px-2 mb-1">
                {t("swapSheet.results")}
              </p>
              {searching ? (
                <div className="flex items-center justify-center py-6">
                  <DotSpinner size="sm" className="text-zinc-500" />
                </div>
              ) : searchResults.length === 0 ? (
                <p className="text-xs text-zinc-500 px-4 py-4 text-center">
                  {t("swapSheet.noResults")}
                </p>
              ) : (
                <div className="space-y-0.5">
                  {searchResults
                    .filter((e) => e.name !== currentExerciseName)
                    .map(renderExerciseItem)}
                </div>
              )}
            </div>
          )}

          {/* Suggestions */}
          {searchQuery.trim().length < 2 && (
            <div>
              {substitutions.length > 0 && (
                <>
                  <p className="text-[10px] font-bold text-zinc-600 uppercase tracking-wider px-2 mb-1">
                    {t("swapSheet.aiSuggestions")}
                  </p>
                  {loadingSuggestions ? (
                    <div className="flex items-center justify-center py-6">
                      <DotSpinner size="sm" className="text-zinc-500" />
                    </div>
                  ) : suggestions.length === 0 ? (
                    <p className="text-xs text-zinc-500 px-4 py-4 text-center">
                      {t("swapSheet.noSuggestions")}
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {suggestions.map(renderExerciseItem)}
                    </div>
                  )}
                </>
              )}

              {/* Hint */}
              {substitutions.length === 0 && (
                <p className="text-xs text-zinc-500 px-4 py-6 text-center">
                  {t("swapSheet.searchHint")}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
