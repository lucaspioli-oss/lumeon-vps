"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, X, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ALL_MODULE_IDS, MODULES, type ModuleId } from "@/lib/modules";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";

interface AddModuleSheetProps {
  open: boolean;
  onClose: () => void;
}

export function AddModuleSheet({ open, onClose }: AddModuleSheetProps) {
  const t = useTranslations("modules");
  const { enabled, setEnabled } = useEnabledModules();
  const [busyId, setBusyId] = useState<ModuleId | null>(null);
  const [error, setError] = useState<string | null>(null);

  const inactive = ALL_MODULE_IDS.filter(
    (id) => !MODULES[id].alwaysOn && !enabled.includes(id),
  );

  if (!open) return null;

  const handleAdd = async (moduleId: ModuleId) => {
    setBusyId(moduleId);
    setError(null);
    try {
      await setEnabled(moduleId, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("addSheet.addError"));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md bg-surface-card border border-slate-700/60 rounded-t-2xl sm:rounded-2xl shadow-2xl shadow-primary-500/10 overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-300"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/60">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Plus size={16} className="text-primary-400" />
              {t("addSheet.title")}
            </h2>
            <p className="text-xs text-[#8A8F98] mt-0.5">
              {t("addSheet.subtitle")}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-[#8A8F98] hover:text-white hover:bg-surface-elevated transition-colors"
            aria-label={t("addSheet.close")}
          >
            <X size={18} />
          </button>
        </div>

        {/* Module list */}
        <div className="max-h-[60vh] overflow-y-auto p-4">
          {inactive.length === 0 ? (
            <div className="text-center py-8">
              <div className="w-12 h-12 rounded-full bg-primary-500/10 border border-primary-500/30 flex items-center justify-center mx-auto mb-3">
                <Check size={20} className="text-primary-400" />
              </div>
              <p className="text-sm font-medium mb-1">{t("addSheet.allEnabledTitle")}</p>
              <p className="text-xs text-[#8A8F98]">
                {t("addSheet.allEnabledSubtitle")}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {inactive.map((moduleId) => {
                const mod = MODULES[moduleId];
                const Icon = mod.icon;
                const busy = busyId === moduleId;
                return (
                  <button
                    key={mod.id}
                    onClick={() => handleAdd(mod.id)}
                    disabled={!!busyId}
                    className={cn(
                      "w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-all",
                      "bg-surface-base border-slate-700/60 hover:border-primary-500/40",
                      "active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed",
                    )}
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                        mod.accent.bg,
                      )}
                    >
                      <Icon size={18} className={mod.accent.text} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{t(`list.${mod.id}.label`)}</p>
                      <p className="text-xs text-[#8A8F98] truncate">
                        {t(`list.${mod.id}.description`)}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {busy ? (
                        <Loader2 size={16} className="text-primary-400 animate-spin" />
                      ) : (
                        <div className="w-7 h-7 rounded-full bg-primary-500/10 border border-primary-500/30 flex items-center justify-center">
                          <Plus size={14} className="text-primary-400" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 text-center mt-3">{error}</p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-700/60 bg-surface-base/40">
          <p className="text-[11px] text-[#5C636E] text-center">
            {t.rich("addSheet.footer", {
              highlight: (chunks) => <span className="text-primary-300/80">{chunks}</span>,
            })}
          </p>
        </div>
      </div>
    </div>
  );
}
