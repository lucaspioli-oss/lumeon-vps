import type { TestCase } from "../types";

export const habitCases: TestCase[] = [
  // ─── Toggle (10) ───
  { id: "hab-tg-01", category: "habit-toggle", input: "marca meditação", expected: [{ type: "toggle_habit" }] },
  { id: "hab-tg-02", category: "habit-toggle", input: "fiz academia", expected: [{ type: "toggle_habit" }] },
  { id: "hab-tg-03", category: "habit-toggle", input: "completei leitura", expected: [{ type: "toggle_habit" }] },
  { id: "hab-tg-04", category: "habit-toggle", input: "tomei o remédio", expected: [{ type: "toggle_habit" }] },
  { id: "hab-tg-05", category: "habit-toggle", input: "marca meditação ontem", expected: [{ type: "toggle_habit", shouldHave: ["date"] }] },
  { id: "hab-tg-06", category: "habit-toggle", input: "Cumprido", expected: [{ type: "toggle_habit" }], history: [{ role: "assistant", content: "🙏 Hora do hábito: Agradecer por mais um dia (09:00). Não deixa pra depois!" }], note: "Reply a notificação de hábito" },
  { id: "hab-tg-07", category: "habit-toggle", input: "já tomei", expected: [{ type: "toggle_habit" }], history: [{ role: "assistant", content: "💊 Lembrete: hora do remédio NAC" }] },
  { id: "hab-tg-08", category: "habit-toggle", input: "fiz minhas atividades", expected: [{ type: "chat" }], note: "Vago demais, deve perguntar quais." },
  { id: "hab-tg-09", category: "habit-toggle", input: "ainda não tomei", expected: [{ type: "chat" }], note: "Negação — não marca." },
  { id: "hab-tg-10", category: "habit-toggle", input: "vou tomar depois", expected: [{ type: "chat" }], note: "Intenção futura — não marca." },

  // ─── Multi-habit toggle (5) ───
  { id: "hab-multi-01", category: "habit-multi", input: "marca tomar sol e corrida", expected: [{ type: "toggle_habit" }, { type: "toggle_habit" }] },
  { id: "hab-multi-02", category: "habit-multi", input: "fiz academia, meditação e leitura", expected: [{ type: "toggle_habit" }, { type: "toggle_habit" }, { type: "toggle_habit" }] },
  { id: "hab-multi-03", category: "habit-multi", input: "marca corrida, alongamento", expected: [{ type: "toggle_habit" }, { type: "toggle_habit" }] },
  { id: "hab-multi-04", category: "habit-multi", input: "completei meditação e diário", expected: [{ type: "toggle_habit" }, { type: "toggle_habit" }] },
  { id: "hab-multi-05", category: "habit-multi", input: "fiz tudo hoje", expected: [{ type: "chat" }], note: "Sem nomes específicos." },

  // ─── Criação (5) ───
  { id: "hab-cr-01", category: "habit-create", input: "quero criar hábito de meditar todo dia", expected: [{ type: "habit", shouldHave: ["name"] }] },
  { id: "hab-cr-02", category: "habit-create", input: "cria hábito beber água", expected: [{ type: "habit" }] },
  { id: "hab-cr-03", category: "habit-create", input: "tomar dutasterida 1 vez por dia", expected: [{ type: "habit", must: { category: "medicine" } }] },
  { id: "hab-cr-04", category: "habit-create", input: "novo hábito academia 3x semana", expected: [{ type: "habit" }] },
  { id: "hab-cr-05", category: "habit-create", input: "quero hábito ler 30 min por dia", expected: [{ type: "habit" }] },

  // ─── Edit/Delete/Undo (10) ───
  { id: "hab-mod-01", category: "habit-modify", input: "muda o horário do remédio pra 10h", expected: [{ type: "edit_habit", shouldHave: ["time"] }] },
  { id: "hab-mod-02", category: "habit-modify", input: "altera meditação pra 2x por dia", expected: [{ type: "edit_habit", must: { dailyFrequency: 2 } }] },
  { id: "hab-mod-03", category: "habit-modify", input: "exclui o hábito academia", expected: [{ type: "delete_habit" }] },
  { id: "hab-mod-04", category: "habit-modify", input: "remove esse hábito", expected: [{ type: "delete_habit" }] },
  { id: "hab-mod-05", category: "habit-modify", input: "desmarca meditação", expected: [{ type: "undo_habit" }] },
  { id: "hab-mod-06", category: "habit-modify", input: "não fiz academia na verdade", expected: [{ type: "undo_habit" }] },
  { id: "hab-mod-07", category: "habit-modify", input: "desmarca o hábito de ontem", expected: [{ type: "undo_habit", shouldHave: ["date"] }] },
  { id: "hab-mod-08", category: "habit-modify", input: "lista meus hábitos de hoje", expected: [{ type: "list_today", must: { filter: "habits" } }] },
  { id: "hab-mod-09", category: "habit-modify", input: "o que falta marcar?", expected: [{ type: "list_today", must: { filter: "habits" } }] },
  { id: "hab-mod-10", category: "habit-modify", input: "quais meus hábitos?", expected: [{ type: "list_today", must: { filter: "habits" } }] },
];
