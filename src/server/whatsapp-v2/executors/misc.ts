/**
 * Executores de leitura/conversa: query (today/finance/training/study),
 * navigate e chat. query é read-only (seguro em dry-run).
 */

import type { Executor } from "../types";
import { prisma, asStr } from "./shared";
import { mealTypeLabel } from "../labels";

const PAGE_LABEL: Record<string, string> = {
  today: "Hoje", month: "Mês", finance: "Finanças", meals: "Refeições", training: "Treino",
  room: "Quarto", tools: "Ferramentas", profile: "Perfil", settings: "Configurações",
  agenda: "Agenda", ranking: "Ranking", social: "Social", messages: "Mensagens",
};

export const chat: Executor = async (args) => {
  return { reply: (asStr(args.response) as string) || "Como posso te ajudar?", mutated: false };
};

export const navigate: Executor = async (args) => {
  const page = asStr(args.page) || "today";
  return { reply: `Abrindo ${PAGE_LABEL[page] || page}: https://lumeonapp.com/${page === "today" ? "dash" : page}`, mutated: false };
};

export const query: Executor = async (args, ctx) => {
  const domain = asStr(args.domain) || "today";

  if (domain === "today") {
    const filter = asStr(args.filter) || "all";
    const s = ctx.snapshot;
    const blocks: string[] = [];
    if (filter === "all" || filter === "habits") {
      blocks.push(s.habits.length ? "🎯 Hábitos:\n" + s.habits.map((h) => `  ${h.doneToday >= h.dailyFrequency ? "✅" : "⬜"} ${h.name} (${h.doneToday}/${h.dailyFrequency})`).join("\n") : "🎯 Hábitos: nenhum.");
    }
    if (filter === "all" || filter === "tasks") {
      const today = s.tasksOpen.filter((t) => t.date === ctx.today);
      blocks.push(today.length ? "📝 Tarefas de hoje:\n" + today.map((t) => `  ⬜ ${t.title}`).join("\n") : "📝 Tarefas de hoje: nenhuma.");
    }
    if (filter === "all" || filter === "events") {
      const today = s.eventsUpcoming.filter((e) => e.startDate === ctx.today);
      blocks.push(today.length ? "📅 Eventos de hoje:\n" + today.map((e) => `  • ${e.title}${e.startTime ? " " + e.startTime : ""}`).join("\n") : "📅 Eventos de hoje: nenhum.");
    }
    if (filter === "all" || filter === "meals") {
      blocks.push(s.mealsToday.length ? "🍽️ Refeições:\n" + s.mealsToday.map((m) => `  • ${mealTypeLabel(ctx.lang, m.type)}${m.note ? ": " + m.note : ""}`).join("\n") : "🍽️ Refeições: nenhuma hoje.");
    }
    if (filter === "all" || filter === "water") {
      blocks.push(`💧 Água: ${s.waterToday?.ml ?? 0}/${s.waterToday?.goalMl ?? 2500}ml.`);
    }
    return { reply: blocks.join("\n\n"), mutated: false };
  }

  if (domain === "finance") {
    const period = asStr(args.period) || "month";
    const today = ctx.today;
    let from = today.slice(0, 7) + "-01";
    if (period === "today") from = today;
    else if (period === "last_7_days") { const d = new Date(today + "T12:00:00"); d.setDate(d.getDate() - 7); from = d.toISOString().slice(0, 10); }
    else if (period === "year") from = today.slice(0, 4) + "-01-01";
    const txns = await prisma.transaction.findMany({ where: { userId: ctx.userId, date: { gte: from, lte: today } }, select: { type: true, amount: true } });
    const exp = txns.filter((t) => t.type === "expense").reduce((a, b) => a + b.amount, 0);
    const inc = txns.filter((t) => t.type === "income").reduce((a, b) => a + b.amount, 0);
    return { reply: `💰 Período (${period}):\n  Receitas: R$ ${inc.toFixed(2)}\n  Despesas: R$ ${exp.toFixed(2)}\n  Saldo total: R$ ${(ctx.snapshot.finance?.balance ?? 0).toFixed(2)}`, mutated: false };
  }

  return { reply: "Essa consulta ainda não está disponível por aqui. Dá uma olhada no app: https://lumeonapp.com", mutated: false };
};
