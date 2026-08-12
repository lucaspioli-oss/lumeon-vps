"use client";

import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { X, Sparkles, Coins, Trophy, WifiOff } from "lucide-react";
import type { Toast as ToastType } from "@/types";
import { ConfettiExplosion } from "./confetti";

interface ToastProps {
  toast: ToastType;
  onClose: (id: string) => void;
}

export function Toast({ toast, onClose }: ToastProps) {
  const isError = toast.type === "error";

  useEffect(() => {
    const timer = setTimeout(() => {
      onClose(toast.id);
    }, toast.duration || (isError ? 6000 : 3000)); // erro fica mais tempo — o usuário precisa ver
    return () => clearTimeout(timer);
  }, [toast.id, onClose, isError]);

  const isBonus = !isError && ((toast.xp && toast.xp >= 10) || (toast.coins && toast.coins >= 2));

  return (
    <div
      className={cn(
        "relative flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg backdrop-blur-sm",
        "animate-in slide-in-from-top-2 fade-in duration-300",
        isError
          ? "bg-red-50 dark:bg-red-950/90 text-red-800 dark:text-red-100 border-2 border-red-300 dark:border-red-800 shadow-xl shadow-red-500/20"
          : isBonus
          ? "bg-gradient-to-r from-primary-600 to-neon-magenta text-white border-2 border-primary-300 shadow-xl shadow-primary-500/50"
          : "bg-white dark:bg-surface-card/95 text-zinc-800 dark:text-white border border-zinc-200 dark:border-slate-700"
      )}
    >
      {/* Confetti quando ganhar XP */}
      {toast.xp && <ConfettiExplosion />}
      {isError && (
        <div className="flex-shrink-0">
          <WifiOff className="w-5 h-5 text-red-500 dark:text-red-400" />
        </div>
      )}
      {isBonus && (
        <div className="flex-shrink-0">
          <Trophy className="w-5 h-5 text-yellow-300 animate-pulse" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <p className={cn(
          "text-sm font-medium break-words",
          isBonus && "font-semibold"
        )}>{toast.message}</p>
        {(toast.xp || toast.coins) && (
          <div className="flex items-center gap-3 mt-1">
            {toast.xp && (
              <span className={cn(
                "flex items-center gap-1 text-xs font-semibold",
                isBonus ? "text-purple-200" : "text-purple-600 dark:text-purple-400"
              )}>
                <Sparkles className="w-3 h-3" />+{toast.xp} XP
              </span>
            )}
            {toast.coins && (
              <span className={cn(
                "flex items-center gap-1 text-xs font-semibold",
                isBonus ? "text-yellow-200" : "text-yellow-600 dark:text-yellow-400"
              )}>
                <Coins className="w-3 h-3" />+{toast.coins}
              </span>
            )}
          </div>
        )}
      </div>
      <button 
        onClick={() => onClose(toast.id)} 
        className={cn(
          "p-2 rounded transition-colors",
          isBonus 
            ? "hover:bg-white/20"
            : "hover:bg-zinc-100 dark:hover:bg-zinc-800"
        )}
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastType[];
  onClose: (id: string) => void;
}

export function ToastContainer({ toasts, onClose }: ToastContainerProps) {
  return (
    <div className="fixed top-[max(1rem,env(safe-area-inset-top,0px))] left-4 right-4 sm:left-auto sm:right-4 z-50 flex flex-col gap-2 max-w-sm sm:mx-0 mx-auto">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onClose={onClose} />
      ))}
    </div>
  );
}
