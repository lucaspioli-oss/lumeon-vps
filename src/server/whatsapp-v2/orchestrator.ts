/**
 * Orquestrador v2 — pipeline completo.
 *
 *   montar contexto (snapshot+IDs, memória, histórico)
 *     → planejar (LLM tool-calling)
 *     → gate de verificação (ações destrutivas pedem confirmação)
 *     → executar
 *     → atualizar memória de ações recentes
 *     → formatar resposta
 *
 * Modo dry-run: roda todo o cérebro SEM gravar no banco (para testes).
 */

import { getServerDate } from "@/lib/server-date";
import type { BotContext, ChatTurn, Lang, ProcessResult, ToolCall } from "./types";
import { buildContext } from "./context";
import { buildSystemPrompt } from "./prompt";
import { planWithTools } from "./llm";
import { TOOLS } from "./tools";
import { EXECUTORS } from "./executors/registry";
import { pushRecent } from "./memory";
import { isConfirm, isCancel, t } from "./labels";

/** Confirmações pendentes (ações destrutivas aguardando sim/não). In-memory. */
interface Pending {
  toolCall: ToolCall;
  expiresAt: number;
  summary: string;
}
const pendingConfirmations = new Map<string, Pending>();
const CONFIRM_TTL_MS = 90_000;

/** Ações que exigem confirmação antes de executar. */
function requiresConfirmation(tc: ToolCall): boolean {
  const op = tc.args?.op;
  const deletors = new Set(["manage_habit", "manage_event", "manage_task", "manage_reminder", "manage_meal", "record_transaction"]);
  return deletors.has(tc.name) && op === "delete";
}

/**
 * Rede de segurança determinística: BEBIDA NOMEADA nunca é água.
 *
 * Exceção consciente ao princípio de "zero regex de idioma" do v2 — é o único
 * erro do bot que CORROMPE dado silenciosamente (13/ago/2026: "500 ml leite
 * semidesnatado italac" virou 500ml de água e a refeição sumiu). A instrução na
 * descrição da tool é a defesa principal; isto é o cinto de segurança.
 */
const NAMED_DRINK =
  /\b(leite|milk|leche|suco|juice|zumo|refrigerante|refri|soda|coca|pepsi|guarana|cafe|coffee|cha|tea|cerveja|beer|vinho|wine|whey|shake|smoothie|iogurte|yogurt|yoghurt|yogur|vitamina|isotonico|gatorade|energetico|achocolatado|nescau|toddy|kombucha|kefir|agua de coco|coconut water|caldo|sopa|soup)\b/;

function normalizeForGuard(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Converte log_water indevido em log_meal, preservando volume e texto. */
function applyDrinkGuard(toolCalls: ToolCall[], message: string, notes: string[]): ToolCall[] {
  const text = normalizeForGuard(message);
  if (!NAMED_DRINK.test(text)) return toolCalls;
  return toolCalls.map((tc) => {
    if (tc.name !== "log_water" || tc.args?.op === "remove") return tc;
    const ml = typeof tc.args?.milliliters === "number" ? tc.args.milliliters : null;
    notes.push("guard: log_water → log_meal (bebida nomeada, não é água)");
    return {
      ...tc,
      name: "log_meal",
      args: {
        mealType: "snack",
        description: message,
        items: [{ name: message, ...(ml ? { quantity: ml, unit: "ml" } : {}) }],
      },
    };
  });
}

function describe(tc: ToolCall): string {
  const a = tc.args || {};
  const name = a.habitName || a.eventTitle || a.taskTitle || a.reminderTitle || a.note || a.mealType || "";
  return `${tc.name}(${a.op}${name ? ` "${name}"` : ""})`;
}

export interface ProcessOptions {
  userId: string;
  message: string;
  lang?: Lang;
  today?: string;
  history?: ChatTurn[];
  /** true = NÃO grava no banco (modo de teste). */
  dryRun?: boolean;
  /** true = pula o gate de confirmação e executa ações destrutivas direto (testes E2E). */
  confirmDestructive?: boolean;
  /** Contexto pré-montado (testes podem injetar). */
  context?: BotContext;
}

export async function processMessageV2(opts: ProcessOptions): Promise<ProcessResult> {
  const dryRun = opts.dryRun ?? false;
  const today = opts.today ?? getServerDate();
  const lang = opts.lang ?? "pt";
  const notes: string[] = [];

  // ── 0) Confirmação pendente? ──────────────────────────────
  const pending = pendingConfirmations.get(opts.userId);
  if (pending && Date.now() < pending.expiresAt && !dryRun) {
    if (isConfirm(lang, opts.message)) {
      pendingConfirmations.delete(opts.userId);
      const ctx = opts.context ?? (await buildContext({ userId: opts.userId, lang, today, history: opts.history }));
      const res = await runToolCalls([pending.toolCall], ctx, { dryRun, confirmDestructive: true }, notes);
      return finalize(res, [pending.toolCall], lang, dryRun, "confirmed", notes);
    }
    if (isCancel(lang, opts.message)) {
      pendingConfirmations.delete(opts.userId);
      return { reply: "Ok, cancelado! ✅", toolCalls: [], mutated: false, usage: { inputTokens: 0, outputTokens: 0 }, model: "—", dryRun, notes };
    }
    pendingConfirmations.delete(opts.userId); // mensagem nova → descarta pendência
  }

  // ── 1) Contexto ──────────────────────────────────────────
  const ctx = opts.context ?? (await buildContext({ userId: opts.userId, lang, today, history: opts.history }));

  // ── 2) Planejar ──────────────────────────────────────────
  const system = buildSystemPrompt(ctx);
  const plan = await planWithTools({ system, history: ctx.history, userMessage: opts.message, tools: TOOLS });
  const toolCalls = applyDrinkGuard(plan.toolCalls, opts.message, notes);
  notes.push(`plan: ${toolCalls.map(describe).join(", ") || "(vazio)"}`);

  if (!toolCalls.length) {
    return { reply: t(lang, "not_understood"), toolCalls, mutated: false, usage: plan.usage, model: plan.model, dryRun, notes };
  }

  // ── 3) Gate de verificação (ações destrutivas) ───────────
  if (!opts.confirmDestructive) {
    const destructive = toolCalls.find(requiresConfirmation);
    if (destructive) {
      const summary = describe(destructive);
      if (!dryRun) pendingConfirmations.set(opts.userId, { toolCall: destructive, expiresAt: Date.now() + CONFIRM_TTL_MS, summary });
      notes.push(`gate: confirmação exigida para ${summary}`);
      const name = (destructive.args?.habitName || destructive.args?.eventTitle || destructive.args?.taskTitle || destructive.args?.reminderTitle || destructive.args?.mealType || destructive.args?.note || "isso") as string;
      return {
        reply: `Confirma excluir "${name}"? Responda *sim* ou *não*.`,
        toolCalls, mutated: false, usage: plan.usage, model: plan.model, dryRun, notes,
      };
    }
  }

  // ── 4/5) Executar + memória ──────────────────────────────
  const res = await runToolCalls(toolCalls, ctx, { dryRun, confirmDestructive: opts.confirmDestructive ?? false }, notes);
  return finalize(res, toolCalls, lang, dryRun, plan.model, notes, plan.usage);
}

async function runToolCalls(
  toolCalls: ToolCall[],
  ctx: BotContext,
  opts: { dryRun: boolean; confirmDestructive: boolean },
  notes: string[],
): Promise<{ replies: string[]; mutated: boolean }> {
  const replies: string[] = [];
  let mutated = false;

  // check_in/day antes de marcações de hábito (estado correto)
  const ordered = [...toolCalls].sort((a, b) => (a.name === "manage_day" ? -1 : 0) - (b.name === "manage_day" ? -1 : 0));

  for (const tc of ordered) {
    const exec = EXECUTORS[tc.name];
    if (!exec) { notes.push(`sem executor: ${tc.name}`); continue; }
    try {
      const r = await exec(tc.args || {}, ctx, { dryRun: opts.dryRun });
      if (r.reply) replies.push(r.reply);
      mutated = mutated || r.mutated;
      if (r.entities?.length) {
        // alimenta a memória de ações recentes (tanto store global quanto ctx local)
        if (!opts.dryRun) pushRecent(ctx.userId, r.entities);
        ctx.recentActions.push(...r.entities);
      }
    } catch (err) {
      notes.push(`erro em ${tc.name}: ${err instanceof Error ? err.message : String(err)}`);
      replies.push(t(ctx.lang, "generic_error"));
    }
  }
  return { replies, mutated };
}

function finalize(
  res: { replies: string[]; mutated: boolean },
  toolCalls: ToolCall[],
  lang: Lang,
  dryRun: boolean,
  model: string,
  notes: string[],
  usage = { inputTokens: 0, outputTokens: 0 },
): ProcessResult {
  return {
    reply: res.replies.filter((r) => r && r.trim()).join("\n\n") || t(lang, "not_understood"),
    toolCalls,
    mutated: res.mutated,
    usage,
    model,
    dryRun,
    notes,
  };
}
