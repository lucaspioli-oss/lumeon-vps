"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { AlertTriangle, RefreshCw } from "lucide-react";

interface ErrorAlertProps {
  message?: string;
  retry?: () => void;
  className?: string;
  compact?: boolean;
}

export function ErrorAlert({
  message,
  retry,
  className,
  compact = false,
}: ErrorAlertProps) {
  const t = useTranslations("ui");
  const resolvedMessage = message ?? t("errorAlert.defaultMessage");
  if (compact) {
    return (
      <div className={cn("flex items-center gap-2 px-3 py-2 rounded-xl bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900/40", className)}>
        <AlertTriangle className="w-4 h-4 text-red-500 flex-shrink-0" />
        <span className="text-xs text-red-600 dark:text-red-400 flex-1">{resolvedMessage}</span>
        {retry && (
          <button
            onClick={retry}
            className="p-1.5 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 transition-colors min-w-[32px] min-h-[32px] flex items-center justify-center"
            aria-label={t("errorAlert.retry")}
          >
            <RefreshCw className="w-3.5 h-3.5 text-red-500" />
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-center justify-center py-8 px-4 text-center", className)}>
      <div className="w-12 h-12 rounded-2xl bg-red-50 dark:bg-red-950/20 flex items-center justify-center mb-3">
        <AlertTriangle className="w-6 h-6 text-red-500" />
      </div>
      <p className="text-sm font-medium text-zinc-600 dark:text-zinc-400 mb-1">
        {resolvedMessage}
      </p>
      {retry && (
        <button
          onClick={retry}
          className="mt-3 flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 rounded-xl hover:bg-red-100 dark:hover:bg-red-950/50 transition-colors min-h-[44px]"
        >
          <RefreshCw className="w-4 h-4" />
          {t("errorAlert.retry")}
        </button>
      )}
    </div>
  );
}
