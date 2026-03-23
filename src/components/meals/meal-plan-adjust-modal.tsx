"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { X, Settings2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { GeneratingOverlay } from "./generating-overlay";

interface MealPlanAdjustModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdjust: (text: string) => Promise<void>;
  adjusting: boolean;
  remainingAdjustments: number;
}

export function MealPlanAdjustModal({
  isOpen,
  onClose,
  onAdjust,
  adjusting,
  remainingAdjustments,
}: MealPlanAdjustModalProps) {
  const [text, setText] = useState("");

  if (!isOpen) return null;

  const handleSubmit = async () => {
    if (!text.trim() || adjusting) return;
    await onAdjust(text.trim());
    setText("");
  };

  const handleClose = () => {
    if (adjusting) return;
    setText("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="bg-white dark:bg-surface-card rounded-2xl w-full max-w-md p-6 animate-in slide-in-from-bottom duration-300 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Settings2 className="w-5 h-5 text-primary-500" />
            <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
              Ajuste Fino
            </h3>
          </div>
          <button
            onClick={handleClose}
            disabled={adjusting}
            className="p-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {adjusting ? (
          <GeneratingOverlay active={adjusting} type="adjust" />
        ) : (
          <>
            <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-3">
              Descreva o que deseja mudar no plano. Ex: &quot;tira banana que não gosto&quot;, &quot;adiciona mais proteína no café&quot;
            </p>

            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="O que você gostaria de ajustar?"
              maxLength={500}
              rows={3}
              className={cn(
                "w-full px-4 py-2 rounded-xl border transition-colors resize-none mb-1",
                "bg-white dark:bg-zinc-800",
                "border-zinc-300 dark:border-zinc-600",
                "text-zinc-900 dark:text-zinc-100",
                "placeholder-zinc-400 dark:placeholder-zinc-500",
                "focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              )}
            />
            <p className="text-xs text-zinc-500 mb-4">
              {text.length}/500 &middot; {remainingAdjustments} ajuste{remainingAdjustments !== 1 ? "s" : ""} restante{remainingAdjustments !== 1 ? "s" : ""}
            </p>

            <Button
              onClick={handleSubmit}
              disabled={!text.trim() || remainingAdjustments <= 0}
              className="w-full gap-2 glow-sm"
            >
              <Settings2 className="w-4 h-4" />
              Aplicar Ajuste
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
