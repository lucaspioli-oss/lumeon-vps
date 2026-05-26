"use client";

import { Info } from "lucide-react";
import { useState } from "react";
import { useTranslations } from "next-intl";

const STORAGE_KEY = "lumeon:open-finance-paused-dismissed";

/**
 * Banner avisando que Open Finance está temporariamente desativado.
 * Dismissible — guarda dismissão em localStorage para não reaparecer.
 */
export function OpenFinancePausedBanner() {
  const t = useTranslations("finance");
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem(STORAGE_KEY) === "1";
  });

  if (dismissed) return null;

  const handleDismiss = () => {
    localStorage.setItem(STORAGE_KEY, "1");
    setDismissed(true);
  };

  return (
    <div className="relative overflow-hidden rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/10 via-fuchsia-500/5 to-cyan-500/10 p-4 backdrop-blur-sm">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-violet-500/20 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-16 -left-16 h-40 w-40 rounded-full bg-cyan-500/15 blur-3xl"
      />
      <div className="relative flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-violet-300">
          <Info size={16} />
        </div>
        <div className="flex-1 space-y-1">
          <h3 className="text-sm font-semibold text-zinc-100">
            {t("openFinance.pausedTitle")}
          </h3>
          <p className="text-xs leading-relaxed text-zinc-400">
            {t("openFinance.pausedDesc1")}{" "}
            <span className="text-zinc-200">{t("openFinance.pausedDescManual")}</span>{" "}
            {t("openFinance.pausedDesc2")}
          </p>
        </div>
        <button
          onClick={handleDismiss}
          className="shrink-0 rounded-lg border border-zinc-700/60 bg-zinc-900/40 px-2.5 py-1 text-[11px] text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-200"
          aria-label={t("openFinance.dismissAria")}
        >
          {t("openFinance.dismiss")}
        </button>
      </div>
    </div>
  );
}
