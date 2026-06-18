/**
 * Lu Brain v2 — Core contracts
 *
 * Réplica isolada do cérebro do bot WhatsApp. NÃO importa nada mutável do
 * bot legado (src/lib/whatsapp-bot.ts). Reusa apenas helpers puros do projeto
 * (Prisma, REWARDS, estimateFromText, cliente OpenAI).
 *
 * Princípios:
 *  - Classificação por TOOL-CALLING tipado (não JSON de tiro único).
 *  - Ferramentas por CONCEITO (semântica universal), não por verbos pt-BR.
 *  - Memória de ações recentes COM IDs → habilita correções e undo.
 *  - Gate de verificação antes de ações duráveis/destrutivas.
 *  - Quase zero regex de idioma; labels numa camada i18n-ready.
 */

export type Lang = "pt" | "en" | "es";

/** Categoria de entidade que o bot cria/edita — usada na memória de ações. */
export type EntityKind =
  | "habit"
  | "habit_completion"
  | "task"
  | "event"
  | "reminder"
  | "meal"
  | "transaction"
  | "water"
  | "workout"
  | "study"
  | "day";

/** Uma chamada de ferramenta produzida pelo planejador (LLM). */
export interface ToolCall {
  /** Nome da ferramenta (ver tools.ts). */
  name: string;
  /** Argumentos já validados contra o schema da ferramenta. */
  args: Record<string, unknown>;
  /** id opcional retornado pelo provedor (para tool-result threading). */
  id?: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

/** Resultado do passo de planejamento. */
export interface PlanResult {
  toolCalls: ToolCall[];
  /** Texto livre que o modelo possa ter produzido junto (raro com tool-calling). */
  assistantText?: string;
  usage: Usage;
  /** Modelo efetivamente usado (para telemetria). */
  model: string;
}

/**
 * Registro de uma entidade tocada por uma ação — é o que permite correções do
 * tipo "isso não é hábito, é refeição" referenciando por ID (não por nome).
 */
export interface RecentEntity {
  kind: EntityKind;
  id: string;
  /** Nome/título legível (para fuzzy fallback e exibição no contexto). */
  name: string;
  /** Verbo da ação: created | completed | updated | deleted | logged. */
  action: "created" | "completed" | "uncompleted" | "updated" | "deleted" | "logged";
  /** Metadados úteis para reverter (ex: mealType, date, amount, xp concedido). */
  meta?: Record<string, unknown>;
  /** ISO timestamp de quando a ação ocorreu (servidor). */
  at: string;
}

/** Resultado da execução de UMA tool call. */
export interface ExecResult {
  /** Texto de resposta ao usuário (pode ser vazio se outra ação responde). */
  reply: string;
  /** Houve mutação no banco? (controla activityVersion e modo dry-run). */
  mutated: boolean;
  /** Entidades tocadas — alimentam a memória de ações recentes. */
  entities?: RecentEntity[];
  /** Se a ação pediu confirmação ao usuário (não executou de fato). */
  awaitingConfirmation?: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Snapshot do estado do usuário, montado COM IDs (diferente do legado). */
export interface UserSnapshot {
  isAdmin: boolean;
  stats: { level: number; totalXp: number; totalCoins: number; globalStreak: number } | null;
  habits: Array<{ id: string; name: string; icon: string; category: string; dailyFrequency: number; doneToday: number }>;
  tasksOpen: Array<{ id: string; title: string; date: string; priority: string }>;
  eventsUpcoming: Array<{ id: string; title: string; startDate: string; startTime: string | null }>;
  remindersOpen: Array<{ id: string; title: string; dueDate: string | null; amount: number | null }>;
  mealsToday: Array<{ id: string; type: string; note: string | null }>;
  finance: { balance: number; monthExpense: number; monthIncome: number; accounts: Array<{ id: string; name: string }>; categories: Array<{ id: string; name: string }> } | null;
  waterToday: { ml: number; goalMl: number } | null;
}

/** Contexto completo passado ao planejador e aos executores. */
export interface BotContext {
  userId: string;
  lang: Lang;
  /** Data do servidor YYYY-MM-DD. */
  today: string;
  snapshot: UserSnapshot;
  /** Ações recentes (com IDs) desta sessão — habilita correção/undo. */
  recentActions: RecentEntity[];
  /** Histórico conversacional recente (turnos). */
  history: ChatTurn[];
}

/** Saída final do orquestrador. */
export interface ProcessResult {
  reply: string;
  toolCalls: ToolCall[];
  mutated: boolean;
  usage: Usage;
  model: string;
  dryRun: boolean;
  /** Notas de verificação/raciocínio (para debug do harness). */
  notes: string[];
}

/** Assinatura de um executor de ferramenta. */
export type Executor = (
  args: Record<string, unknown>,
  ctx: BotContext,
  opts: { dryRun: boolean },
) => Promise<ExecResult>;
