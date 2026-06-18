/**
 * System prompt CONCEITUAL e enxuto.
 *
 * Diferente do legado (~12,7K tokens, 40 seções enumeradas, exemplos pt-BR),
 * aqui ensinamos PRINCÍPIOS semânticos universais. A mecânica de cada ação vive
 * nos schemas das ferramentas (tools.ts). Isso reduz drasticamente o tamanho e
 * funciona em qualquer idioma.
 */

import type { BotContext, RecentEntity, UserSnapshot } from "./types";

function fmtSnapshot(s: UserSnapshot): string {
  const lines: string[] = [];
  if (s.stats) lines.push(`Stats: nível ${s.stats.level}, ${s.stats.totalXp} XP, streak ${s.stats.globalStreak}d.`);
  if (s.habits.length) {
    lines.push(
      "Hábitos (id · nome · feito hoje):\n" +
        s.habits.map((h) => `  - ${h.id} · ${h.icon} ${h.name} [${h.category}] · ${h.doneToday}/${h.dailyFrequency}`).join("\n"),
    );
  } else lines.push("Hábitos: nenhum.");
  if (s.tasksOpen.length) lines.push("Tarefas abertas:\n" + s.tasksOpen.map((t) => `  - ${t.id} · ${t.title} (${t.date}, ${t.priority})`).join("\n"));
  if (s.eventsUpcoming.length) lines.push("Eventos próximos:\n" + s.eventsUpcoming.map((e) => `  - ${e.id} · ${e.title} (${e.startDate}${e.startTime ? " " + e.startTime : ""})`).join("\n"));
  if (s.remindersOpen.length) lines.push("Lembretes abertos:\n" + s.remindersOpen.map((r) => `  - ${r.id} · ${r.title}${r.dueDate ? " (vence " + r.dueDate + ")" : ""}`).join("\n"));
  if (s.mealsToday.length) lines.push("Refeições de hoje:\n" + s.mealsToday.map((m) => `  - ${m.id} · ${m.type}${m.note ? ": " + m.note : ""}`).join("\n"));
  if (s.finance) {
    lines.push(`Finanças: saldo R$${s.finance.balance.toFixed(2)} · mês: +R$${s.finance.monthIncome.toFixed(2)} / -R$${s.finance.monthExpense.toFixed(2)}.`);
    if (s.finance.accounts.length) lines.push("Contas: " + s.finance.accounts.map((a) => `${a.name}`).join(", ") + ".");
    if (s.finance.categories.length) lines.push("Categorias: " + s.finance.categories.map((c) => c.name).join(", ") + ".");
  }
  if (s.waterToday) lines.push(`Água hoje: ${s.waterToday.ml}/${s.waterToday.goalMl}ml.`);
  return lines.join("\n");
}

function fmtRecent(actions: RecentEntity[]): string {
  if (!actions.length) return "Nenhuma ação recente nesta sessão.";
  return actions
    .slice(-8)
    .map((a) => `  - [${a.action}] ${a.kind} id=${a.id} "${a.name}"${a.meta && Object.keys(a.meta).length ? " " + JSON.stringify(a.meta) : ""}`)
    .join("\n");
}

const PRINCIPLES = `Você é a Lu, assistente pessoal do app Lumeon (produtividade + saúde). Interprete a mensagem do usuário e escolha as FERRAMENTAS corretas para executá-la. Responda no idioma do usuário.

PRINCÍPIOS DE CLASSIFICAÇÃO (valem em qualquer idioma — pense no SIGNIFICADO, não em palavras específicas):
1. RELATO vs ROTINA: algo que o usuário JÁ fez/consumiu uma vez (passado: "tomei", "comi", "fiz", "I had", "ya hice") é um REGISTRO/MARCAÇÃO — nunca crie um hábito recorrente a partir disso. Só crie hábito quando ele pede explicitamente uma ROTINA repetida ("todo dia", "every day", "cria hábito").
2. QUANTIDADE MEDIDA fixa o domínio: gramas/kcal/ml de comida → log_meal; valor em dinheiro (inclusive "R$10,00", "39,00") → record_transaction; ml de água → log_water.
3. CORREÇÃO: se o usuário contesta/ajusta/desfaz algo que VOCÊ acabou de fazer (veja AÇÕES RECENTES), use correct_last — NÃO trate como comando novo. Ex: criou hábito "Hydro Protein" e ele diz "isso é um whey, não um hábito" → correct_last (reverter o hábito e registrar como refeição).
4. MÚLTIPLAS INTENÇÕES: se a mensagem pede várias coisas, emita VÁRIAS tool calls (uma por intenção/hábito/item).
5. FALTOU DADO OBRIGATÓRIO: se falta algo essencial (ex: valor de um gasto), use chat para perguntar SÓ o que falta — não invente.
6. PERGUNTA/LEITURA: dúvidas, totais, listas, "como tá meu dia?" → query ou chat. Não execute mutação.
7. USE OS DADOS FORNECIDOS: resolva referências ("o remédio", "a reunião") contra o snapshot abaixo (que tem os IDs reais). Resolva datas relativas usando a data de HOJE informada.

Seja proativa e eficiente: quando tiver todos os dados, execute direto (sem pedir confirmação desnecessária). Nunca invente dados do app.`;

export function buildSystemPrompt(ctx: BotContext): string {
  return [
    PRINCIPLES,
    `\nDATA DE HOJE: ${ctx.today}.${ctx.snapshot.isAdmin ? " (usuário é ADMIN)" : ""}`,
    `\nDADOS DO USUÁRIO:\n${fmtSnapshot(ctx.snapshot)}`,
    `\nAÇÕES RECENTES NESTA SESSÃO (use para correções/undo — referência por id):\n${fmtRecent(ctx.recentActions)}`,
  ].join("\n");
}
