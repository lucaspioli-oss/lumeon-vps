/**
 * Lumeon Modules — fonte única da verdade.
 *
 * Define os 7 módulos do produto, os 5 perfis de onboarding,
 * e helpers para parsing/serialização do User.selectedFeatures.
 *
 * Núcleo fixo: `habitos` e `quarto` são sempre ativos (alwaysOn).
 */

import type { LucideIcon } from "lucide-react";
import {
  Calendar,
  Castle,
  DollarSign,
  Dumbbell,
  GraduationCap,
  Settings2,
  Target,
  Utensils,
} from "lucide-react";

/* ------------------------------------------------------------------ */
/*  TYPES                                                              */
/* ------------------------------------------------------------------ */

export type ModuleId =
  | "habitos"
  | "agenda"
  | "financeiro"
  | "refeicao"
  | "ferramentas"
  | "treino"
  | "estudos"
  | "quarto";

export type ProfileId =
  | "produtividade"
  | "estudante"
  | "saude"
  | "financeiro"
  | "completo"
  | "personalizado";

export interface ModuleConfig {
  id: ModuleId;
  label: string;
  description: string;
  icon: LucideIcon;
  emoji: string;
  route: string;
  /** Sempre ativo, não pode ser desabilitado pelo usuário. */
  alwaysOn: boolean;
  /** IDs de tabs do bottom-nav que pertencem a este módulo. */
  navTabs: string[];
  /** Cor de destaque (Tailwind classes para o card de seleção). */
  accent: {
    text: string;
    bg: string;
    border: string;
  };
}

export interface ProfileConfig {
  id: ProfileId;
  label: string;
  tagline: string;
  emoji: string;
  /** Módulos pré-selecionados ao escolher este perfil. */
  modules: ModuleId[];
}

/* ------------------------------------------------------------------ */
/*  MODULES                                                            */
/* ------------------------------------------------------------------ */

export const MODULES: Record<ModuleId, ModuleConfig> = {
  habitos: {
    id: "habitos",
    label: "Hábitos",
    description: "Rotina diária, tarefas, lembretes e Day System",
    icon: Target,
    emoji: "🎯",
    route: "/dash",
    alwaysOn: true,
    navTabs: ["home", "month"],
    accent: {
      text: "text-green-400",
      bg: "bg-green-500/10",
      border: "border-green-500/30",
    },
  },
  agenda: {
    id: "agenda",
    label: "Agenda",
    description: "Eventos, Google Calendar e compromissos",
    icon: Calendar,
    emoji: "📅",
    route: "/agenda",
    alwaysOn: false,
    navTabs: ["agenda"],
    accent: {
      text: "text-blue-400",
      bg: "bg-blue-500/10",
      border: "border-blue-500/30",
    },
  },
  financeiro: {
    id: "financeiro",
    label: "Financeiro",
    description: "Gastos, contas e Open Finance",
    icon: DollarSign,
    emoji: "💰",
    route: "/finance",
    alwaysOn: false,
    navTabs: ["finance"],
    accent: {
      text: "text-emerald-400",
      bg: "bg-emerald-500/10",
      border: "border-emerald-500/30",
    },
  },
  refeicao: {
    id: "refeicao",
    label: "Refeição",
    description: "Alimentação, macros, água e plano alimentar",
    icon: Utensils,
    emoji: "🍽️",
    route: "/meals",
    alwaysOn: false,
    navTabs: ["meals"],
    accent: {
      text: "text-orange-400",
      bg: "bg-orange-500/10",
      border: "border-orange-500/30",
    },
  },
  ferramentas: {
    id: "ferramentas",
    label: "Ferramentas",
    description: "Pomodoro, cronômetro de trabalho e foco",
    icon: Settings2,
    emoji: "⚙️",
    route: "/tools",
    alwaysOn: false,
    navTabs: ["tools"],
    accent: {
      text: "text-purple-400",
      bg: "bg-purple-500/10",
      border: "border-purple-500/30",
    },
  },
  treino: {
    id: "treino",
    label: "Treino",
    description: "Academia, exercícios, planos e PRs",
    icon: Dumbbell,
    emoji: "💪",
    route: "/training",
    alwaysOn: false,
    navTabs: ["training"],
    accent: {
      text: "text-cyan-400",
      bg: "bg-cyan-500/10",
      border: "border-cyan-500/30",
    },
  },
  estudos: {
    id: "estudos",
    label: "Estudos",
    description: "Plano de estudos, matérias, sessões e revisões",
    icon: GraduationCap,
    emoji: "📚",
    route: "/estudos",
    alwaysOn: false,
    navTabs: ["estudos"],
    accent: {
      text: "text-indigo-400",
      bg: "bg-indigo-500/10",
      border: "border-indigo-500/30",
    },
  },
  quarto: {
    id: "quarto",
    label: "Quarto & Loja",
    description: "Personalize seu espaço, personagens e itens",
    icon: Castle,
    emoji: "🏰",
    route: "/room",
    alwaysOn: true,
    navTabs: ["room"],
    accent: {
      text: "text-pink-400",
      bg: "bg-pink-500/10",
      border: "border-pink-500/30",
    },
  },
};

export const ALL_MODULE_IDS: readonly ModuleId[] = [
  "habitos",
  "agenda",
  "financeiro",
  "refeicao",
  "ferramentas",
  "treino",
  "estudos",
  "quarto",
] as const;

export const ALWAYS_ON_MODULES: readonly ModuleId[] = [
  "habitos",
  "quarto",
] as const;

/* ------------------------------------------------------------------ */
/*  PROFILES                                                           */
/* ------------------------------------------------------------------ */

export const PROFILES: Record<ProfileId, ProfileConfig> = {
  produtividade: {
    id: "produtividade",
    label: "Produtividade",
    tagline: "Organizar trabalho, estudo e rotina",
    emoji: "🎯",
    modules: ["habitos", "agenda", "ferramentas", "estudos", "quarto"],
  },
  estudante: {
    id: "estudante",
    label: "Estudante",
    tagline: "Vestibular, concurso ou faculdade — estudo organizado",
    emoji: "📚",
    modules: ["habitos", "estudos", "agenda", "ferramentas", "quarto"],
  },
  saude: {
    id: "saude",
    label: "Saúde & Bem-estar",
    tagline: "Cuidar do corpo: comida, treino e hábitos",
    emoji: "💪",
    modules: ["habitos", "refeicao", "treino", "quarto"],
  },
  financeiro: {
    id: "financeiro",
    label: "Vida Financeira",
    tagline: "Controlar gastos e organizar a grana",
    emoji: "💰",
    modules: ["habitos", "financeiro", "agenda", "quarto"],
  },
  completo: {
    id: "completo",
    label: "Lumeon Completo",
    tagline: "Quero explorar tudo que o app oferece",
    emoji: "🌟",
    modules: [
      "habitos",
      "agenda",
      "financeiro",
      "refeicao",
      "ferramentas",
      "treino",
      "estudos",
      "quarto",
    ],
  },
  personalizado: {
    id: "personalizado",
    label: "Personalizado",
    tagline: "Eu escolho exatamente o que ativar",
    emoji: "⚙️",
    modules: ["habitos", "quarto"],
  },
};

export const PROFILE_ORDER: readonly ProfileId[] = [
  "produtividade",
  "estudante",
  "saude",
  "financeiro",
  "completo",
  "personalizado",
] as const;

/* ------------------------------------------------------------------ */
/*  LEGACY MAPPING                                                     */
/* ------------------------------------------------------------------ */

/**
 * Mapeia IDs do onboarding legado (`/bem-vindo` antigo) para os novos.
 * `null` significa "removido — não tem equivalente direto".
 */
const LEGACY_ID_MAP: Record<string, ModuleId | null> = {
  // Legacy IDs
  habitos: "habitos",
  nutricao: "refeicao",
  treino: "treino",
  financas: "financeiro",
  agenda: "agenda",
  produtividade: "ferramentas",
  remedios: null, // virou parte de Hábitos (lembretes)
  // New IDs (idempotência)
  refeicao: "refeicao",
  financeiro: "financeiro",
  ferramentas: "ferramentas",
  quarto: "quarto",
};

/* ------------------------------------------------------------------ */
/*  HELPERS                                                            */
/* ------------------------------------------------------------------ */

export function getModulesForProfile(profileId: ProfileId): ModuleId[] {
  return [...(PROFILES[profileId]?.modules ?? ALWAYS_ON_MODULES)];
}

/**
 * Parseia o campo `User.selectedFeatures` (JSON string) para a lista de
 * ModuleIds. Aplica mapping de IDs legados e garante núcleo (alwaysOn).
 */
export function parseSelectedFeatures(
  selectedFeatures: string | null | undefined,
): ModuleId[] {
  const result = new Set<ModuleId>(ALWAYS_ON_MODULES);

  if (!selectedFeatures) {
    return Array.from(result);
  }

  try {
    const arr = JSON.parse(selectedFeatures);
    if (!Array.isArray(arr)) return Array.from(result);

    for (const raw of arr) {
      if (typeof raw !== "string") continue;
      // ID de módulo atual válido — passa direto (evita depender do
      // LEGACY_ID_MAP para módulos novos, que silenciosamente os descartaria).
      if ((ALL_MODULE_IDS as readonly string[]).includes(raw)) {
        result.add(raw as ModuleId);
        continue;
      }
      // Caso contrário, tenta mapear de um ID legado.
      const mapped = LEGACY_ID_MAP[raw];
      if (mapped) result.add(mapped);
    }
  } catch {
    // JSON inválido — retorna núcleo
  }

  return Array.from(result);
}

/**
 * Serializa lista de módulos para `User.selectedFeatures`.
 * Garante núcleo (alwaysOn) sempre presente e remove duplicatas.
 */
export function serializeModules(modules: ModuleId[]): string {
  const set = new Set<ModuleId>(modules);
  for (const m of ALWAYS_ON_MODULES) set.add(m);
  // Mantém ordem canônica
  const ordered = ALL_MODULE_IDS.filter((id) => set.has(id));
  return JSON.stringify(ordered);
}

type UserModuleState = {
  selectedFeatures?: string | null;
  onboardingCompleted?: boolean | null;
};

/**
 * Retorna os módulos ativos para um usuário.
 *
 * **Compat retroativo:** se `onboardingCompleted=false`, libera todos os
 * módulos. Isso protege usuários que existiam antes do novo sistema —
 * eles continuam tendo acesso total até passarem pelo novo onboarding.
 */
export function getEnabledModules(user: UserModuleState): ModuleId[] {
  if (!user.onboardingCompleted) {
    return [...ALL_MODULE_IDS];
  }
  return parseSelectedFeatures(user.selectedFeatures);
}

export function isModuleEnabledForUser(
  user: UserModuleState,
  moduleId: ModuleId,
): boolean {
  if (MODULES[moduleId]?.alwaysOn) return true;
  return getEnabledModules(user).includes(moduleId);
}

/**
 * Filtra uma lista de tabs do bottom-nav baseado nos módulos ativos.
 * Tabs que não pertencem a nenhum módulo (ex: futuro "social") passam livres.
 */
export function isNavTabEnabled(
  user: UserModuleState,
  tabId: string,
): boolean {
  const enabled = getEnabledModules(user);
  for (const moduleId of enabled) {
    if (MODULES[moduleId].navTabs.includes(tabId)) return true;
  }
  // Se a tab não pertence a nenhum módulo, deixa visível (compat com tabs futuras)
  const ownedByAnyModule = ALL_MODULE_IDS.some((mid) =>
    MODULES[mid].navTabs.includes(tabId),
  );
  return !ownedByAnyModule;
}
