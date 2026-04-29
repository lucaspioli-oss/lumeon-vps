import { z } from "zod";

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato YYYY-MM-DD");

const monthString = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Mês deve estar no formato YYYY-MM");

const cuid = z.string().min(1, "ID inválido");

export const transactionTypeSchema = z.enum(["income", "expense"]);

export const transactionCreateSchema = z.object({
  type: transactionTypeSchema,
  amount: z.coerce.number().positive("Valor deve ser positivo").max(99_999_999),
  date: dateString.optional(),
  note: z.string().max(500).optional().nullable(),
  categoryId: cuid,
  currency: z.string().length(3).default("BRL").optional(),
  source: z.enum(["manual", "whatsapp", "import", "recurring"]).default("manual").optional(),
  sourceRef: z.string().max(200).optional().nullable(),
});

export const transactionUpdateSchema = z.object({
  type: transactionTypeSchema.optional(),
  amount: z.coerce.number().positive().max(99_999_999).optional(),
  date: dateString.optional(),
  note: z.string().max(500).optional().nullable(),
  categoryId: cuid.optional(),
});

export const recurringCreateSchema = z.object({
  type: transactionTypeSchema,
  amount: z.coerce.number().positive().max(99_999_999),
  note: z.string().max(500).optional().nullable(),
  dayOfMonth: z.coerce.number().int().min(1).max(31),
  categoryId: cuid,
  active: z.boolean().optional().default(true),
});

export const recurringUpdateSchema = recurringCreateSchema.partial();

export const summaryQuerySchema = z.object({
  period: z
    .enum(["today", "day", "week", "month", "year", "thismonth", "custom"])
    .optional()
    .default("thismonth"),
  month: monthString.optional(),
  startDate: dateString.optional(),
  endDate: dateString.optional(),
});

export const chartDataQuerySchema = summaryQuerySchema;

export const transactionListQuerySchema = z.object({
  date: dateString.optional(),
  month: monthString.optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

// Budgets — Fase 1
export const budgetCreateSchema = z.object({
  categoryId: cuid.optional().nullable(),
  name: z.string().min(1).max(80).optional().nullable(),
  amount: z.coerce.number().positive().max(99_999_999),
  period: z.enum(["monthly", "weekly", "yearly"]).default("monthly"),
  rolloverEnabled: z.boolean().optional().default(false),
  startMonth: monthString,
  endMonth: monthString.optional().nullable(),
  active: z.boolean().optional().default(true),
});

export const budgetUpdateSchema = budgetCreateSchema.partial();

// Goals — Fase 2
export const goalTypeSchema = z.enum([
  "savings",
  "debt_payoff",
  "purchase",
  "emergency_fund",
  "other",
]);

export const goalCreateSchema = z.object({
  title: z.string().min(1).max(120),
  description: z.string().max(500).optional().nullable(),
  emoji: z.string().max(8).optional().default("🎯"),
  type: goalTypeSchema.default("savings"),
  targetAmount: z.coerce.number().positive().max(99_999_999),
  currentAmount: z.coerce.number().min(0).max(99_999_999).optional().default(0),
  currency: z.string().length(3).default("BRL").optional(),
  targetDate: dateString.optional().nullable(),
  startDate: dateString.optional(),
  pluggyAccountId: cuid.optional().nullable(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().default("#8B5CF6"),
});

export const goalUpdateSchema = goalCreateSchema.partial().extend({
  status: z.enum(["active", "completed", "abandoned", "paused"]).optional(),
});

export const goalContributionSchema = z.object({
  amount: z.coerce.number().positive().max(99_999_999),
  date: dateString.optional(),
  source: z.enum(["manual", "recurring", "auto_round_up"]).optional().default("manual"),
  note: z.string().max(300).optional().nullable(),
});

// Alerts — Fase 3
export const alertTypeSchema = z.enum([
  "budget_overrun",
  "unusual_spend",
  "bill_due",
  "low_balance",
  "income_spike",
  "card_high",
  "goal_milestone",
]);

export const alertRuleUpdateSchema = z.object({
  enabled: z.boolean().optional(),
  threshold: z.coerce.number().optional().nullable(),
  channel: z.enum(["whatsapp", "in_app", "email"]).optional(),
});

export type TransactionCreateInput = z.infer<typeof transactionCreateSchema>;
export type TransactionUpdateInput = z.infer<typeof transactionUpdateSchema>;
export type RecurringCreateInput = z.infer<typeof recurringCreateSchema>;
export type SummaryQueryInput = z.infer<typeof summaryQuerySchema>;
export type BudgetCreateInput = z.infer<typeof budgetCreateSchema>;
export type GoalCreateInput = z.infer<typeof goalCreateSchema>;
export type GoalContributionInput = z.infer<typeof goalContributionSchema>;
