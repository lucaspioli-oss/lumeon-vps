"use client";

import useSWR from "swr";
import {
  ALL_MODULE_IDS,
  ALWAYS_ON_MODULES,
  MODULES,
  type ModuleId,
} from "@/lib/modules";

interface ModulesResponse {
  enabled: ModuleId[];
  onboardingCompleted: boolean;
}

const fetcher = async (url: string): Promise<ModulesResponse> => {
  const res = await fetch(url);
  if (!res.ok) {
    if (res.status === 401) {
      return { enabled: [...ALWAYS_ON_MODULES], onboardingCompleted: false };
    }
    throw new Error("Failed to load modules");
  }
  return res.json();
};

/**
 * Hook que retorna os módulos ativos do usuário atual.
 *
 * **Compat retroativo:** se `onboardingCompleted=false` (usuário antigo
 * que ainda não passou pelo novo onboarding), retorna TODOS os módulos
 * pra não quebrar a navegação dele.
 */
export function useEnabledModules() {
  const { data, error, isLoading, mutate } = useSWR<ModulesResponse>(
    "/api/user/modules",
    fetcher,
    {
      revalidateOnFocus: false,
      dedupingInterval: 30_000,
    },
  );

  const enabled =
    data?.enabled ??
    (data?.onboardingCompleted ? [...ALWAYS_ON_MODULES] : [...ALL_MODULE_IDS]);

  const isEnabled = (moduleId: ModuleId): boolean => {
    if (MODULES[moduleId]?.alwaysOn) return true;
    return enabled.includes(moduleId);
  };

  const isNavTabEnabled = (tabId: string): boolean => {
    for (const moduleId of enabled) {
      if (MODULES[moduleId].navTabs.includes(tabId)) return true;
    }
    // Tabs que não pertencem a nenhum módulo ficam visíveis (compat)
    const ownedByAnyModule = ALL_MODULE_IDS.some((mid) =>
      MODULES[mid].navTabs.includes(tabId),
    );
    return !ownedByAnyModule;
  };

  const setEnabled = async (moduleId: ModuleId, value: boolean) => {
    const res = await fetch("/api/user/modules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ moduleId, enabled: value }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error ?? "Falha ao atualizar módulo");
    }
    const json = await res.json();
    await mutate({ ...(data ?? { onboardingCompleted: true }), enabled: json.enabled }, false);
    return json.enabled as ModuleId[];
  };

  return {
    enabled,
    onboardingCompleted: data?.onboardingCompleted ?? false,
    isEnabled,
    isNavTabEnabled,
    setEnabled,
    isLoading,
    error,
    refresh: () => mutate(),
  };
}
