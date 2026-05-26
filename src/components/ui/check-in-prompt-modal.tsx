"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Rocket, X } from "lucide-react";
import { Button } from "./button";

interface CheckInPromptModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCheckIn: () => void;
}

export function CheckInPromptModal({ isOpen, onClose, onCheckIn }: CheckInPromptModalProps) {
  const t = useTranslations("ui");
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setShow(true);
    } else {
      setShow(false);
    }
  }, [isOpen]);

  if (!isOpen && !show) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-300 p-4",
        show ? "opacity-100" : "opacity-0"
      )}
      onClick={onClose}
    >
      <div
        className={cn(
          "relative bg-gradient-to-br from-[#0F172A] via-primary-900/20 to-[#0F172A] border-2 border-primary-500/50",
          "rounded-2xl p-6 max-w-md w-full shadow-2xl shadow-primary-500/20 max-h-[85vh] overflow-y-auto",
          "animate-in zoom-in-95 duration-300"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <X className="w-5 h-5 text-zinc-400" />
        </button>

        {/* Icon */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div className="absolute inset-0 bg-primary-500/30 rounded-full blur-2xl animate-pulse" />
            <div className="relative bg-gradient-to-br from-neon-blue to-primary-600 rounded-full p-5">
              <Rocket className="w-12 h-12 text-white" />
            </div>
          </div>
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold text-center text-white mb-3">
          {t("checkInPrompt.title")}
        </h2>

        {/* Message */}
        <p className="text-center text-zinc-300 mb-6 leading-relaxed">
          {t("checkInPrompt.message")}
        </p>

        {/* Buttons */}
        <div className="space-y-3">
          <Button
            onClick={onCheckIn}
            className="w-full bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold py-3 glow-sm"
          >
            {t("checkInPrompt.startMission")}
          </Button>
          <button
            onClick={onClose}
            className="w-full py-3 text-sm text-zinc-400 hover:text-zinc-300 transition-colors font-medium"
          >
            {t("checkInPrompt.notNow")}
          </button>
        </div>
      </div>
    </div>
  );
}
