"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Lock, ArrowRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MODULES, type ModuleId } from "@/lib/modules";
import { useEnabledModules } from "@/lib/hooks/use-enabled-modules";

interface ModuleGuardProps {
  moduleId: ModuleId;
  children: React.ReactNode;
}

/**
 * Bloqueia acesso a uma rota caso o módulo correspondente esteja desativado.
 * Em vez de redirecionar, exibe uma tela com call-to-action para ativar o módulo.
 */
export function ModuleGuard({ moduleId, children }: ModuleGuardProps) {
  const t = useTranslations("modules");
  const { isEnabled, setEnabled, isLoading } = useEnabledModules();
  const [activating, setActivating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (isLoading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-primary-400 animate-spin" />
      </div>
    );
  }

  if (isEnabled(moduleId)) {
    return <>{children}</>;
  }

  const mod = MODULES[moduleId];
  const Icon = mod.icon;

  const handleActivate = async () => {
    setActivating(true);
    setError(null);
    try {
      await setEnabled(moduleId, true);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : t("guard.activateError"));
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4 py-12">
      <div className="max-w-md w-full text-center">
        <div className="relative inline-block mb-6">
          <div
            className={cn(
              "w-20 h-20 rounded-2xl flex items-center justify-center mx-auto",
              mod.accent.bg,
              mod.accent.border,
              "border",
            )}
          >
            <Icon size={32} className={mod.accent.text} />
          </div>
          <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-surface-card border border-slate-700/60 flex items-center justify-center">
            <Lock size={14} className="text-[#8A8F98]" />
          </div>
        </div>

        <h1 className="text-2xl font-bold mb-2">
          {t("guard.disabledTitle", { module: t(`list.${mod.id}.label`) })}
        </h1>
        <p className="text-sm text-[#8A8F98] mb-8 max-w-sm mx-auto leading-relaxed">
          {t("guard.disabledSubtitle", { description: t(`list.${mod.id}.description`) })}
        </p>

        <button
          onClick={handleActivate}
          disabled={activating}
          className={cn(
            "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200 flex items-center justify-center gap-2",
            "bg-primary-600 text-white hover:bg-primary-700 shadow-lg shadow-primary-500/25",
            "active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed",
          )}
        >
          {activating ? (
            <>
              <Loader2 size={16} className="animate-spin" /> {t("guard.activating")}
            </>
          ) : (
            <>
              {t("guard.activate", { module: t(`list.${mod.id}.label`) })} <ArrowRight size={16} />
            </>
          )}
        </button>

        {error && <p className="text-xs text-red-400 mt-3">{error}</p>}

        <button
          onClick={() => router.push("/dash")}
          className="mt-3 text-xs text-[#8A8F98] hover:text-white transition-colors"
        >
          {t("guard.backHome")}
        </button>
      </div>
    </div>
  );
}
