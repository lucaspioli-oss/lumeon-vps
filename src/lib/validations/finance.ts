import { z } from "zod";
import { SUPPORTED_CURRENCIES } from "@/lib/finance/currency";

/**
 * Moedas suportadas (unidade de conta, sem câmbio). Fonte única do conjunto:
 * `@/lib/finance/currency`. Validação reusada na rota PUT /api/settings.
 */
export const currencySchema = z.enum(SUPPORTED_CURRENCIES);

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data deve estar no formato YYYY-MM-DD");

const monthString = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Mês deve estar no formato YYYY-MM");

const cuid = z.string().min(1, "ID inválido");

export const transactionTypeSchema = z.enum(["income", "expense", "transfer"]);

export const transactionCreateSchema = z
  .object({
    type: transactionTypeSchema,
    amount: z.coerce.number().positive("Valor deve ser positivo").max(99_999_999),
    date: dateString.optional(),
    note: z.string().max(500).optional().nullable(),
    categoryId: cuid.optional(), // opcional para transfer (sistema usa "Transferência")
    currency: z.string().length(3).default("BRL").optional(),
    source: z.enum(["manual", "whatsapp", "import", "recurring"]).default("manual").optional(),
    sourceRef: z.string().max(200).optional().nullable(),
    bankAccountId: cuid.optional().nullable(),    // origem (transfer) ou conta única
    toBankAccountId: cuid.optional().nullable(),  // só transfer
    creditCardId: cuid.optional().nullable(),
    categoryHint: z.string().min(2).max(30).optional(), // se preenchido, sistema cria/resolve categoria
  })
  .superRefine((d, ctx) => {
    if (d.type === "transfer") {
      if (!d.bankAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["bankAccountId"], message: "Transferência requer conta de origem" });
      }
      if (!d.toBankAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["toBankAccountId"], message: "Transferência requer conta de destino" });
      }
      if (d.bankAccountId && d.toBankAccountId && d.bankAccountId === d.toBankAccountId) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["toBankAccountId"], message: "Origem e destino não podem ser iguais" });
      }
    } else {
      // income/expense exigem categoryId OU categoryHint
      if (!d.categoryId && !d.categoryHint) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["categoryId"], message: "Categoria é obrigatória" });
      }
    }
  });

export const transactionUpdateSchema = z.object({
  type: transactionTypeSchema.optional(),
  amount: z.coerce.number().positive().max(99_999_999).optional(),
  date: dateString.optional(),
  note: z.string().max(500).optional().nullable(),
  categoryId: cuid.optional(),
  bankAccountId: cuid.optional().nullable(),
  toBankAccountId: cuid.optional().nullable(),
  creditCardId: cuid.optional().nullable(),
});

export const recurringFrequencySchema = z.enum([
  "daily",
  "weekly",
  "biweekly",
  "monthly",
  "quarterly",
  "yearly",
]);

export const recurringCreateSchema = z
  .object({
    type: transactionTypeSchema,
    amount: z.coerce.number().positive().max(99_999_999),
    note: z.string().max(500).optional().nullable(),
    dayOfMonth: z.coerce.number().int().min(1).max(31),
    categoryId: cuid,
    active: z.boolean().optional().default(true),
    frequency: recurringFrequencySchema.optional().default("monthly"),
    weekDay: z.coerce.number().int().min(0).max(6).optional().nullable(),
    monthWeek: z.coerce.number().int().min(-1).max(5).optional().nullable(),
    startDate: dateString.optional().nullable(),
    endDate: dateString.optional().nullable(),
  })
  .superRefine((d, ctx) => {
    // weekly/biweekly exigem weekDay
    if ((d.frequency === "weekly" || d.frequency === "biweekly") && (d.weekDay === null || d.weekDay === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["weekDay"],
        message: "Frequência semanal exige weekDay (0-6)",
      });
    }
    // endDate >= startDate quando ambos presentes
    if (d.startDate && d.endDate && d.endDate < d.startDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate deve ser igual ou posterior ao startDate",
      });
    }
  });

// .partial() não funciona em ZodEffects; expomos a versão "loose" para PUT.
export const recurringUpdateSchema = z.object({
  type: transactionTypeSchema.optional(),
  amount: z.coerce.number().positive().max(99_999_999).optional(),
  note: z.string().max(500).optional().nullable(),
  dayOfMonth: z.coerce.number().int().min(1).max(31).optional(),
  categoryId: cuid.optional(),
  active: z.boolean().optional(),
  frequency: recurringFrequencySchema.optional(),
  weekDay: z.coerce.number().int().min(0).max(6).optional().nullable(),
  monthWeek: z.coerce.number().int().min(-1).max(5).optional().nullable(),
  startDate: dateString.optional().nullable(),
  endDate: dateString.optional().nullable(),
});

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
