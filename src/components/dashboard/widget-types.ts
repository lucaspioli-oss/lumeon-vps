import type { ModuleId } from '@/lib/modules';

export type WidgetId =
  | 'ai-insights'
  | 'stats-insight'
  | 'habits-insight'
  | 'mission'
  | 'habits-list'
  | 'finance-dashboard'
  | 'quick-actions'
  | 'tasks-quick'
  | 'meals-quick'
  | 'macros'
  | 'water'
  | 'reminders'
  | 'work-timer'
  | 'voice-command'
  | 'daily-score'
  | 'upcoming-events'
  | 'streak-heatmap'
  | 'activity-feed'
  | 'focus-score'
  | 'room-preview'
  | 'training'
  | 'estudos';

/**
 * Mapeia cada widget ao módulo a que pertence. Widgets de módulos
 * desativados não são renderizados (mas continuam no layout salvo, então
 * voltam à mesma posição quando o módulo é reativado).
 *
 * Widgets transversais (gamification, score, voz, atalhos) ficam ligados
 * a `habitos` por ser parte do núcleo (alwaysOn).
 */
export const WIDGET_TO_MODULE: Record<WidgetId, ModuleId> = {
  'ai-insights': 'habitos',
  'stats-insight': 'habitos',
  'habits-insight': 'habitos',
  'mission': 'habitos',
  'habits-list': 'habitos',
  'finance-dashboard': 'financeiro',
  'quick-actions': 'habitos',
  'tasks-quick': 'habitos',
  'meals-quick': 'refeicao',
  'macros': 'refeicao',
  'water': 'refeicao',
  'reminders': 'habitos',
  'work-timer': 'ferramentas',
  'voice-command': 'habitos',
  'daily-score': 'habitos',
  'upcoming-events': 'agenda',
  'streak-heatmap': 'habitos',
  'activity-feed': 'habitos',
  'focus-score': 'ferramentas',
  'room-preview': 'quarto',
  'training': 'treino',
  'estudos': 'estudos',
};

export type ColumnType = 'left' | 'center' | 'right';

export interface Widget {
  id: WidgetId;
  title: string;
  description?: string;
}

// Metadados dos widgets (para UI de adicionar cards)
export const WIDGET_METADATA: Record<WidgetId, Widget> = {
  'ai-insights': { id: 'ai-insights', title: 'Insights IA', description: 'Análise inteligente do seu dia' },
  'stats-insight': { id: 'stats-insight', title: 'Estatísticas', description: 'Visão geral de XP, nível e moedas' },
  'habits-insight': { id: 'habits-insight', title: 'Insights de Hábitos', description: 'Resumo de progresso dos hábitos' },
  'mission': { id: 'mission', title: 'Missão do Dia', description: 'Check-in/out e progresso diário' },
  'habits-list': { id: 'habits-list', title: 'Lista de Hábitos', description: 'Toggle e acompanhamento de hábitos' },
  'finance-dashboard': { id: 'finance-dashboard', title: 'Finanças', description: 'Resumo financeiro e transações' },
  'quick-actions': { id: 'quick-actions', title: 'Ações Rápidas', description: 'Atalhos para ações comuns' },
  'tasks-quick': { id: 'tasks-quick', title: 'Tarefas', description: 'Resumo de tarefas do dia' },
  'meals-quick': { id: 'meals-quick', title: 'Alimentação', description: 'Resumo de refeições' },
  'macros': { id: 'macros', title: 'Macros & Calorias', description: 'Acompanhamento de macronutrientes e calorias' },
  'water': { id: 'water', title: 'Hidratação', description: 'Meta de consumo de água diário' },
  'reminders': { id: 'reminders', title: 'Lembretes', description: 'Lembretes pendentes e financeiros' },
  'work-timer': { id: 'work-timer', title: 'Cronômetro', description: 'Timer de trabalho e descanso' },
  'voice-command': { id: 'voice-command', title: 'Comando por Voz', description: 'Crie tarefas, refeições e mais com a voz' },
  'daily-score': { id: 'daily-score', title: 'Score do Dia', description: 'Pontuação agregada do seu progresso diário' },
  'upcoming-events': { id: 'upcoming-events', title: 'Próximos Eventos', description: 'Agenda dos próximos dias' },
  'streak-heatmap': { id: 'streak-heatmap', title: 'Mapa de Streak', description: 'Visualização de 60 dias de consistência' },
  'activity-feed': { id: 'activity-feed', title: 'Atividade Recente', description: 'Timeline de ações do dia' },
  'focus-score': { id: 'focus-score', title: 'Foco & Produtividade', description: 'Tempo de trabalho e pomodoros' },
  'room-preview': { id: 'room-preview', title: 'Meu Quarto', description: 'Visualize e personalize seu quarto' },
  'training': { id: 'training', title: 'Treino', description: 'Progresso semanal e iniciar treino' },
  'estudos': { id: 'estudos', title: 'Estudos', description: 'Horas da semana, revisões e iniciar estudo' },
};

// Layout V2: colunas livres (legado)
export interface DashboardLayoutV2 {
  layoutVersion: 2;
  columns: {
    left: WidgetId[];
    center: WidgetId[];
    right: WidgetId[];
  };
}

// Layout V3: colunas livres + widgets ocultos
export interface DashboardLayoutV3 {
  layoutVersion: 3;
  columns: {
    left: WidgetId[];
    center: WidgetId[];
    right: WidgetId[];
  };
  hidden: WidgetId[]; // widgets removidos/ocultos do dashboard
}

// Layout padrão V3 (baseado no layout do piolitales@gmail.com)
const DEFAULT_LAYOUT: DashboardLayoutV3 = {
  layoutVersion: 3,
  columns: {
    left: ['daily-score', 'stats-insight', 'habits-insight', 'streak-heatmap', 'ai-insights'],
    center: ['room-preview', 'mission', 'habits-list', 'upcoming-events'],
    right: ['finance-dashboard', 'macros', 'water', 'reminders', 'focus-score', 'training'],
  },
  hidden: ['quick-actions', 'tasks-quick', 'meals-quick', 'voice-command', 'work-timer', 'activity-feed'],
};

// Todos os widgets disponíveis
export const ALL_WIDGET_IDS: WidgetId[] = [
  'ai-insights',
  'stats-insight',
  'habits-insight',
  'mission',
  'habits-list',
  'finance-dashboard',
  'quick-actions',
  'tasks-quick',
  'meals-quick',
  'macros',
  'water',
  'reminders',
  'work-timer',
  'voice-command',
  'daily-score',
  'upcoming-events',
  'streak-heatmap',
  'activity-feed',
  'focus-score',
  'room-preview',
  'training',
];

const STORAGE_KEY = 'lumeon-dashboard-layout';
const HEIGHTS_STORAGE_KEY = 'lumeon-dashboard-widget-heights';

// Tipo para alturas customizadas de widgets (em pixels)
export type WidgetHeights = Partial<Record<WidgetId, number>>;

// ════════════════════════════════════════════════════════════════
// SAVE / LOAD / MIGRATE
// ════════════════════════════════════════════════════════════════

// Carrega layout instantâneo do localStorage (sync, para evitar flash)
export function loadWidgetLayoutSync(): DashboardLayoutV3 | null {
  try {
    if (typeof window === 'undefined') return null;
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;
    const layout = JSON.parse(stored);
    if (layout.layoutVersion === 3) return validateAndMerge(layout);
    if (layout.layoutVersion === 2) return migrateV2ToV3(layout);
    if (layout.layoutVersion === 1 || layout.order) {
      return migrateV2ToV3(migrateV1ToV2(layout));
    }
    return null;
  } catch {
    return null;
  }
}

// Salva layout V3 no banco de dados (via API)
export async function saveWidgetLayout(layout: DashboardLayoutV3) {
  try {
    // Salva também no localStorage como backup/cache
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));

    // Salva no banco via API
    await fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ dashboardLayout: layout }),
    });
  } catch (error) {
    console.error('Failed to save widget layout:', error);
  }
}

// Carrega layout do banco de dados (via API) com fallback para localStorage
export async function loadWidgetLayout(): Promise<DashboardLayoutV3 | null> {
  try {
    // Tenta carregar do banco primeiro
    const response = await fetch('/api/settings');
    if (response.ok) {
      const settings = await response.json();
      if (settings.dashboardLayout) {
        const layout = settings.dashboardLayout;

        // V3 (atual)
        if (layout.layoutVersion === 3) {
          return validateAndMerge(layout);
        }

        // V2 → V3
        if (layout.layoutVersion === 2) {
          return migrateV2ToV3(layout);
        }

        // V1 → V3 (via V2)
        if (layout.layoutVersion === 1 || layout.order) {
          const v2 = migrateV1ToV2(layout);
          return migrateV2ToV3(v2);
        }
      }
    }

    // Fallback: tenta localStorage se API falhar ou não tiver layout salvo
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return null;

    const layout = JSON.parse(stored);

    // V3 (atual)
    if (layout.layoutVersion === 3) {
      return validateAndMerge(layout);
    }

    // V2 → V3
    if (layout.layoutVersion === 2) {
      return migrateV2ToV3(layout);
    }

    // V1 → V3 (via V2)
    if (layout.layoutVersion === 1 || layout.order) {
      const v2 = migrateV1ToV2(layout);
      return migrateV2ToV3(v2);
    }

    return null;
  } catch (error) {
    console.error('Failed to load widget layout:', error);
    return null;
  }
}

// Migra V2 → V3 (adiciona campo hidden)
function migrateV2ToV3(v2Layout: DashboardLayoutV2): DashboardLayoutV3 {
  const v3Layout: DashboardLayoutV3 = {
    layoutVersion: 3,
    columns: {
      left: [...(v2Layout.columns.left || [])],
      center: [...(v2Layout.columns.center || [])],
      right: [...(v2Layout.columns.right || [])],
    },
    hidden: [],
  };

  return validateAndMerge(v3Layout);
}

// Migra V1 → V2 (legado, para compatibilidade)
function migrateV1ToV2(oldLayout: any): DashboardLayoutV2 {
  const LEGACY_WIDGET_COLUMNS: Record<WidgetId, ColumnType> = {
    'stats-insight': 'left',
    'habits-insight': 'left',
    'mission': 'center',
    'habits-list': 'center',
    'finance-dashboard': 'right',
    'quick-actions': 'right',
    'tasks-quick': 'right',
    'meals-quick': 'right',
    'water': 'right',
  };

  const newLayout: DashboardLayoutV2 = {
    layoutVersion: 2,
    columns: {
      left: [],
      center: [],
      right: [],
    },
  };

  if (oldLayout.order && Array.isArray(oldLayout.order)) {
    oldLayout.order.forEach((widgetId: WidgetId) => {
      const column = LEGACY_WIDGET_COLUMNS[widgetId];
      if (column && newLayout.columns[column]) {
        newLayout.columns[column].push(widgetId);
      }
    });
  } else if (oldLayout.left || oldLayout.center || oldLayout.right) {
    newLayout.columns.left = oldLayout.left || [];
    newLayout.columns.center = oldLayout.center || [];
    newLayout.columns.right = oldLayout.right || [];
  }

  return newLayout;
}

// Valida e faz merge inteligente
function validateAndMerge(layout: DashboardLayoutV3): DashboardLayoutV3 {
  const result: DashboardLayoutV3 = {
    layoutVersion: 3,
    columns: {
      left: [...(layout.columns.left || [])],
      center: [...(layout.columns.center || [])],
      right: [...(layout.columns.right || [])],
    },
    hidden: [...(layout.hidden || [])],
  };

  // Remove duplicatas e widgets inválidos
  const seenWidgets = new Set<WidgetId>();

  // Validar colunas
  (['left', 'center', 'right'] as ColumnType[]).forEach((col) => {
    result.columns[col] = result.columns[col].filter((widgetId) => {
      if (!ALL_WIDGET_IDS.includes(widgetId)) return false; // Widget inválido
      if (seenWidgets.has(widgetId)) return false; // Duplicata
      seenWidgets.add(widgetId);
      return true;
    });
  });

  // Validar hidden
  result.hidden = result.hidden.filter((widgetId) => {
    if (!ALL_WIDGET_IDS.includes(widgetId)) return false;
    if (seenWidgets.has(widgetId)) return false;
    seenWidgets.add(widgetId);
    return true;
  });

  // Adiciona widgets faltantes na coluna center (padrão)
  const missingWidgets = ALL_WIDGET_IDS.filter((id) => !seenWidgets.has(id));
  if (missingWidgets.length > 0) {
    result.columns.center.push(...missingWidgets);
  }

  return result;
}

// ════════════════════════════════════════════════════════════════
// HELPERS
// ════════════════════════════════════════════════════════════════

// Retorna layout padrão V3
export function getDefaultLayout(): DashboardLayoutV3 {
  return JSON.parse(JSON.stringify(DEFAULT_LAYOUT)); // Deep clone
}

// Reseta layout para o padrão e limpa hidden
export function resetLayoutToDefault() {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(HEIGHTS_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to reset layout:', error);
  }
}

// Salva alturas customizadas no localStorage
export function saveWidgetHeights(heights: WidgetHeights): void {
  try {
    localStorage.setItem(HEIGHTS_STORAGE_KEY, JSON.stringify(heights));
  } catch (error) {
    console.error('Failed to save widget heights:', error);
  }
}

// Carrega alturas customizadas do localStorage
export function loadWidgetHeights(): WidgetHeights {
  try {
    const stored = localStorage.getItem(HEIGHTS_STORAGE_KEY);
    if (!stored) return {};
    const parsed = JSON.parse(stored);
    const result: WidgetHeights = {};
    for (const key of Object.keys(parsed)) {
      if (ALL_WIDGET_IDS.includes(key as WidgetId) && typeof parsed[key] === 'number' && parsed[key] > 0) {
        result[key as WidgetId] = parsed[key];
      }
    }
    return result;
  } catch (error) {
    console.error('Failed to load widget heights:', error);
    return {};
  }
}

// Reseta alturas customizadas
export function resetWidgetHeights(): void {
  try {
    localStorage.removeItem(HEIGHTS_STORAGE_KEY);
  } catch (error) {
    console.error('Failed to reset widget heights:', error);
  }
}

/**
 * Filtra um layout removendo widgets cujos módulos estão desativados.
 * NÃO altera o layout salvo — apenas o que é renderizado. Quando o módulo
 * é reativado, o widget volta automaticamente para a posição original.
 */
export function filterLayoutByEnabledModules(
  layout: DashboardLayoutV3,
  enabledModules: readonly ModuleId[],
): DashboardLayoutV3 {
  const enabledSet = new Set<ModuleId>(enabledModules);
  const isWidgetVisible = (widgetId: WidgetId) =>
    enabledSet.has(WIDGET_TO_MODULE[widgetId]);

  return {
    layoutVersion: 3,
    columns: {
      left: layout.columns.left.filter(isWidgetVisible),
      center: layout.columns.center.filter(isWidgetVisible),
      right: layout.columns.right.filter(isWidgetVisible),
    },
    hidden: layout.hidden.filter(isWidgetVisible),
  };
}

// Encontra em qual container um widget está
export function findContainerForWidget(
  layout: DashboardLayoutV3,
  widgetId: WidgetId
): ColumnType | 'hidden' | null {
  if (layout.columns.left.includes(widgetId)) return 'left';
  if (layout.columns.center.includes(widgetId)) return 'center';
  if (layout.columns.right.includes(widgetId)) return 'right';
  if (layout.hidden.includes(widgetId)) return 'hidden';
  return null;
}

// Remove widget de uma coluna e adiciona em hidden
export function hideWidget(
  layout: DashboardLayoutV3,
  widgetId: WidgetId
): DashboardLayoutV3 {
  const container = findContainerForWidget(layout, widgetId);

  if (!container || container === 'hidden') {
    return layout; // Já está oculto ou não existe
  }

  const newLayout: DashboardLayoutV3 = {
    layoutVersion: 3,
    columns: {
      left: layout.columns.left.filter((id) => id !== widgetId),
      center: layout.columns.center.filter((id) => id !== widgetId),
      right: layout.columns.right.filter((id) => id !== widgetId),
    },
    hidden: [...layout.hidden, widgetId],
  };

  return newLayout;
}

// Adiciona widget de hidden para uma coluna
export function showWidget(
  layout: DashboardLayoutV3,
  widgetId: WidgetId,
  targetColumn: ColumnType = 'center'
): DashboardLayoutV3 {
  if (!layout.hidden.includes(widgetId)) {
    return layout; // Widget não está oculto
  }

  const newLayout: DashboardLayoutV3 = {
    layoutVersion: 3,
    columns: {
      ...layout.columns,
      [targetColumn]: [...layout.columns[targetColumn], widgetId],
    },
    hidden: layout.hidden.filter((id) => id !== widgetId),
  };

  return newLayout;
}
