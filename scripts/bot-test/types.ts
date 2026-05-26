/**
 * Test case types — used by all bot test cases.
 */

export type ActionType =
  | "check_in" | "check_out" | "undo_checkin" | "undo_checkout"
  | "habit" | "toggle_habit" | "edit_habit" | "delete_habit" | "undo_habit"
  | "task" | "complete_task" | "edit_task" | "delete_task" | "undo_task"
  | "event" | "edit_event" | "delete_event"
  | "reminder" | "edit_reminder" | "delete_reminder" | "resolve_reminder"
  | "expense" | "income" | "edit_transaction" | "delete_transaction"
  | "recurring_transaction" | "adjust_balance" | "query_finance" | "transfer"
  | "meal" | "edit_meal" | "delete_meal"
  | "water" | "undo_water"
  | "list_today" | "navigate"
  | "select_character" | "select_room"
  | "admin_todo"
  | "chat" | "unknown";

export interface ExpectedAction {
  type: ActionType;
  /** Campos críticos que DEVEM bater. Comparação shallow exact. */
  must?: Record<string, string | number | boolean | null>;
  /** Para "chat", regex que deve dar match no campo `response`. */
  responseMatches?: RegExp;
  /** Marca o campo como "qualquer valor é ok" (pelo menos existir). */
  shouldHave?: string[];
  /** Marca o campo como "NÃO deve estar presente". */
  mustNotHave?: string[];
}

export interface TestCase {
  id: string;
  /** Categoria pra agregação de métricas. */
  category: string;
  /** Texto que o usuário enviaria. */
  input: string;
  /** Lista de ações esperadas — em ordem. */
  expected: ExpectedAction[];
  /** Sub-tags pra granularidade. */
  tags?: string[];
  /** Comentário descrevendo o caso. */
  note?: string;
  /** Se preenchido, força um histórico antes da mensagem (simula context). */
  history?: { role: "user" | "assistant"; content: string }[];
}

export interface RunResult {
  caseId: string;
  category: string;
  input: string;
  expected: ExpectedAction[];
  actual: Record<string, unknown>[];
  passStrict: boolean;
  passLoose: boolean;
  failures: string[];
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
}

export interface RunSummary {
  startedAt: string;
  endedAt: string;
  totalCases: number;
  passStrict: number;
  passLoose: number;
  byCategory: Record<string, { total: number; passStrict: number; passLoose: number }>;
  byIntent: Record<string, { expected: number; matched: number }>;
  failures: RunResult[];
  totalCostCents: number;
  p50Ms: number;
  p95Ms: number;
}
