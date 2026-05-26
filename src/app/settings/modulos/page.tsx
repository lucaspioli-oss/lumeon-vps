"use client";

import { useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowLeft, Lock, Sparkles, Loader2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { ALL_MODULE_IDS, MODULES, type ModuleId } from "@/lib/modules";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";

export default function MeusModulosPage() {
  const t = useTranslations("settings");
  const tMod = useTranslations("modules");
  const { enabled, isLoading, setEnabled } = useEnabledModules();
  const [busyId, setBusyId] = useState<ModuleId | null>(null);
  const [confirmDisable, setConfirmDisable] = useState<ModuleId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleToggle = async (moduleId: ModuleId, nextValue: boolean) => {
    setBusyId(moduleId);
    setError(null);
    try {
      await setEnabled(moduleId, nextValue);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("modules.errorSaving"));
    } finally {
      setBusyId(null);
      setConfirmDisable(null);
    }
  };

  const requestToggle = (moduleId: ModuleId) => {
    if (MODULES[moduleId].alwaysOn) return;
    const isCurrentlyEnabled = enabled.includes(moduleId);
    if (isCurrentlyEnabled) {
      // Pede confirmação ao desativar
      setConfirmDisable(moduleId);
    } else {
      handleToggle(moduleId, true);
    }
  };

  return (
    <div className="min-h-screen bg-surface-base text-white">
      <div className="max-w-2xl mx-auto px-4 py-6 pb-32">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/settings"
            className="p-2 -ml-2 rounded-lg text-[#8A8F98] hover:text-white hover:bg-surface-elevated transition-colors"
            aria-label={t("back")}
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-xl font-bold">{t("modules.title")}</h1>
            <p className="text-xs text-[#8A8F98]">
              {t("modules.subtitle")}
            </p>
          </div>
        </div>

        {/* Info banner */}
        <div className="mb-5 p-3.5 rounded-xl bg-primary-500/5 border border-primary-500/20">
          <p className="text-xs text-primary-200/90 leading-relaxed">
            <Sparkles size={12} className="inline mr-1.5 -mt-0.5" />
            {t.rich("modules.infoBanner", {
              strong: (chunks) => <strong className="font-semibold">{chunks}</strong>,
            })}
          </p>
        </div>

        {/* Loading */}
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="w-6 h-6 text-primary-400 animate-spin" />
          </div>
        ) : (
          <div className="space-y-2">
            {ALL_MODULE_IDS.map((moduleId) => {
              const mod = MODULES[moduleId];
              const Icon = mod.icon;
              const isModuleEnabled = enabled.includes(moduleId);
              const locked = mod.alwaysOn;
              const busy = busyId === moduleId;
              return (
                <div
                  key={mod.id}
                  className={cn(
                    "flex items-center gap-3 p-4 rounded-xl border transition-colors",
                    isModuleEnabled
                      ? `${mod.accent.bg} ${mod.accent.border}`
                      : "bg-surface-card border-slate-700/60",
                  )}
                >
                  <div
                    className={cn(
                      "w-11 h-11 rounded-xl flex items-center justify-center shrink-0",
                      mod.accent.bg,
                    )}
                  >
                    <Icon size={20} className={mod.accent.text} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold">{tMod(`list.${mod.id}.label`)}</p>
                      {locked && (
                        <Lock size={11} className="text-[#5C636E] shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-[#8A8F98] mt-0.5">
                      {locked ? t("modules.coreAlwaysOn") : tMod(`list.${mod.id}.description`)}
                    </p>
                  </div>
                  <button
                    onClick={() => requestToggle(mod.id)}
                    disabled={locked || busy}
                    aria-label={isModuleEnabled ? t("modules.disableAria", { module: tMod(`list.${mod.id}.label`) }) : t("modules.enableAria", { module: tMod(`list.${mod.id}.label`) })}
                    className={cn(
                      "relative w-11 h-6 rounded-full transition-colors shrink-0",
                      isModuleEnabled ? "bg-primary-500" : "bg-slate-700",
                      locked && "opacity-50 cursor-not-allowed",
                      busy && "opacity-60",
                    )}
                  >
                    <div
                      className={cn(
                        "absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all duration-200 flex items-center justify-center",
                        isModuleEnabled ? "left-[22px]" : "left-0.5",
                      )}
                    >
                      {busy && (
                        <Loader2 size={10} className="text-primary-500 animate-spin" />
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {error && (
          <p className="text-xs text-red-400 text-center mt-4">{error}</p>
        )}
      </div>

      {/* Confirmation modal */}
      {confirmDisable && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setConfirmDisable(null)}
        >
          <div
            className="max-w-sm w-full bg-surface-card border border-slate-700/60 rounded-2xl shadow-2xl p-6 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle size={20} className="text-amber-400" />
            </div>
            <h3 className="text-base font-semibold text-center mb-2">
              {t("modules.confirmDisableTitle", { module: tMod(`list.${confirmDisable}.label`) })}
            </h3>
            <p className="text-xs text-[#8A8F98] text-center mb-5 leading-relaxed">
              {t("modules.confirmDisableText")}
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirmDisable(null)}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium text-[#8A8F98] hover:text-white border border-slate-700/60 hover:border-slate-600 transition-colors"
              >
                {t("modules.cancel")}
              </button>
              <button
                onClick={() => handleToggle(confirmDisable, false)}
                disabled={busyId === confirmDisable}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                {busyId === confirmDisable ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  t("modules.disable")
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
