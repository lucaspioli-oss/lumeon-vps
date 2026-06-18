/**
 * Motor de CORREÇÃO/UNDO — a peça que o legado não tinha.
 *
 * Quando o usuário contesta/desfaz algo que o bot acabou de fazer, o planejador
 * emite correct_last. Aqui localizamos a entidade recente (por ID, vinda da
 * memória de ações) e a REVERTEMOS de forma determinística; em mode=replace,
 * ainda executamos a ação correta.
 *
 * Exemplo canônico (bug real): criou hábito "Hydro Protein" → usuário diz
 * "hydro protein é um whey, não um hábito" → undo do hábito + log_meal.
 */

import type { BotContext, Executor, ExecResult, RecentEntity } from "../types";
import { dropEntity } from "../memory";
import { t } from "../labels";
import { asStr } from "./shared";
import { BASE_EXECUTORS } from "./base";

/** Constrói a tool call inversa para uma entidade recente. */
function inverseCall(e: RecentEntity): { tool: string; args: Record<string, unknown> } | null {
  switch (e.kind) {
    case "habit":
      // hábito criado → excluir
      return { tool: "manage_habit", args: { op: "delete", habitName: e.name } };
    case "habit_completion":
      return { tool: "manage_habit", args: { op: "uncomplete", habitName: e.name, date: (e.meta?.date as string) || undefined } };
    case "meal":
      return { tool: "manage_meal", args: { op: "delete", mealType: e.meta?.mealType || "snack" } };
    case "task":
      return e.action === "completed"
        ? { tool: "manage_task", args: { op: "undo", taskTitle: e.name } }
        : { tool: "manage_task", args: { op: "delete", taskTitle: e.name } };
    case "event":
      return { tool: "manage_event", args: { op: "delete", eventTitle: e.name } };
    case "reminder":
      return { tool: "manage_reminder", args: { op: "delete", reminderTitle: e.name } };
    case "transaction":
      return { tool: "record_transaction", args: { op: "delete", note: e.name, amount: e.meta?.amount } };
    case "water":
      return { tool: "log_water", args: { op: "remove", milliliters: (e.meta?.ml as number) || 250 } };
    default:
      return null;
  }
}

/** Acha a entidade alvo na memória da SESSÃO (ctx.recentActions). */
function pickTarget(ctx: BotContext, targetKind?: string): RecentEntity | null {
  const list = ctx.recentActions;
  if (!list.length) return null;
  if (targetKind) {
    // aceita "habit" casando também com "habit_completion"
    for (let i = list.length - 1; i >= 0; i--) {
      const k = list[i].kind;
      if (k === targetKind || (targetKind === "habit" && k === "habit_completion")) return list[i];
    }
  }
  return list[list.length - 1];
}

export const correct_last: Executor = async (args, ctx, opts): Promise<ExecResult> => {
  const mode = asStr(args.mode) || "undo";
  const targetKind = asStr(args.targetKind);
  const target = pickTarget(ctx, targetKind);

  if (!target) {
    return { reply: t(ctx.lang, "nothing_to_undo"), mutated: false };
  }

  const replies: string[] = [];
  const entities: RecentEntity[] = [];
  let mutated = false;

  // 1) Reverter a ação anterior (se ela foi uma criação/marcação/registro).
  const reversible = target.action === "created" || target.action === "completed" || target.action === "logged" || target.action === "updated";
  if (reversible) {
    const inv = inverseCall(target);
    if (inv) {
      const exec = BASE_EXECUTORS[inv.tool];
      if (exec) {
        const res = await exec(inv.args, ctx, opts);
        if (res.reply) replies.push(res.reply);
        mutated = mutated || res.mutated;
        if (res.entities) entities.push(...res.entities);
        if (!opts.dryRun) dropEntity(ctx.userId, target.kind, target.id);
      }
    }
  }

  // 2) mode=replace → executar a ação correta.
  if (mode === "replace") {
    const repl = args.replacement as { tool?: string; args?: Record<string, unknown> } | undefined;
    const tool = asStr(repl?.tool);
    if (tool && BASE_EXECUTORS[tool]) {
      const res = await BASE_EXECUTORS[tool](repl?.args || {}, ctx, opts);
      if (res.reply) replies.push(res.reply);
      mutated = mutated || res.mutated;
      if (res.entities) entities.push(...res.entities);
    } else if (tool) {
      replies.push("(não consegui aplicar a correção automática — me diga o que registrar)");
    }
  }

  const note = asStr(args.note);
  const head = mode === "replace" ? "Corrigido! ↩️" : "Desfeito! ↩️";
  const body = replies.length ? "\n" + replies.join("\n") : "";
  return {
    reply: `${head}${note ? ` (${note})` : ""}${body}`.trim(),
    mutated,
    entities,
  };
};
