import type { TestCase } from "../types";

export const taskCases: TestCase[] = [
  // ─── Criação direta (15) ───
  { id: "task-01", category: "task-create", input: "consertar o portão", expected: [{ type: "task", must: { title: "consertar o portão" } }] },
  { id: "task-02", category: "task-create", input: "ligar pro banco", expected: [{ type: "task" }] },
  { id: "task-03", category: "task-create", input: "comprar mantimentos", expected: [{ type: "task" }] },
  { id: "task-04", category: "task-create", input: "enviar relatório", expected: [{ type: "task" }] },
  { id: "task-05", category: "task-create", input: "Lavar a frente da casa", expected: [{ type: "task" }] },
  { id: "task-06", category: "task-create", input: "Consertar meu Montblanc", expected: [{ type: "task" }], note: "Bot pediu clarificação no caso real (F11). Esperamos task direto." },
  { id: "task-07", category: "task-create", input: "Enviar anel pra mamãe", expected: [{ type: "task" }] },
  { id: "task-08", category: "task-create", input: "Cortar os limões e colocar na água", expected: [{ type: "task" }] },
  { id: "task-09", category: "task-create", input: "Procurar a bolsa do Anaeque dentro das malas", expected: [{ type: "task" }], note: "F11 — bot pediu clarificação. 'Procurar X' = task." },
  { id: "task-10", category: "task-create", input: "Ligar para o neguinho", expected: [{ type: "task" }] },
  { id: "task-11", category: "task-create", input: "comprar cordas para o violão", expected: [{ type: "task" }] },
  { id: "task-12", category: "task-create", input: "preciso ligar pro João", expected: [{ type: "task" }] },
  { id: "task-13", category: "task-create", input: "passar no banco amanhã", expected: [{ type: "task", shouldHave: ["date"] }] },
  { id: "task-14", category: "task-create", input: "responder e-mail do cliente", expected: [{ type: "task" }] },
  { id: "task-15", category: "task-create", input: "trocar pneu do carro", expected: [{ type: "task" }] },

  // ─── Compound (5) ───
  { id: "task-comp-01", category: "task-compound", input: "consertar portão, colocar cerca no muro e consertar cana de água do telhado", expected: [{ type: "task" }, { type: "task" }, { type: "task" }], note: "Caso real Thiago." },
  { id: "task-comp-02", category: "task-compound", input: "preciso comprar pão, leite e queijo", expected: [{ type: "task" }, { type: "task" }, { type: "task" }] },
  { id: "task-comp-03", category: "task-compound", input: "ligar pra Maria e mandar e-mail pro Pedro", expected: [{ type: "task" }, { type: "task" }] },
  { id: "task-comp-04", category: "task-compound", input: "passar na lavanderia, no banco e no mercado", expected: [{ type: "task" }, { type: "task" }, { type: "task" }] },
  { id: "task-comp-05", category: "task-compound", input: "concluí a tarefa do mercado e do relatório", expected: [{ type: "complete_task" }, { type: "complete_task" }] },

  // ─── Com data (10) ───
  { id: "task-date-01", category: "task-date", input: "comprar mercado amanhã", expected: [{ type: "task", shouldHave: ["date"] }] },
  { id: "task-date-02", category: "task-date", input: "ligar pra Maria sexta", expected: [{ type: "task", shouldHave: ["date"] }] },
  { id: "task-date-03", category: "task-date", input: "buscar encomenda dia 20", expected: [{ type: "task", shouldHave: ["date"] }] },
  { id: "task-date-04", category: "task-date", input: "resolver imposto semana que vem", expected: [{ type: "task" }] },
  { id: "task-date-05", category: "task-date", input: "passar no cartório depois de amanhã", expected: [{ type: "task" }] },
  { id: "task-date-06", category: "task-date", input: "tarefa urgente: ligar pro chefe agora", expected: [{ type: "task", must: { priority: "high" } }] },
  { id: "task-date-07", category: "task-date", input: "comprar presente daqui a 3 dias", expected: [{ type: "task" }] },
  { id: "task-date-08", category: "task-date", input: "renovar carteira em 1 mês", expected: [{ type: "task" }] },
  { id: "task-date-09", category: "task-date", input: "tarefa de baixa prioridade: arrumar gaveta", expected: [{ type: "task", must: { priority: "low" } }] },
  { id: "task-date-10", category: "task-date", input: "tarefa importante: enviar nota fiscal", expected: [{ type: "task", must: { priority: "high" } }] },

  // ─── Edit/delete/undo/complete (10) ───
  { id: "task-mod-01", category: "task-modify", input: "exclui a tarefa do mercado", expected: [{ type: "delete_task" }] },
  { id: "task-mod-02", category: "task-modify", input: "completei o relatório", expected: [{ type: "complete_task" }] },
  { id: "task-mod-03", category: "task-modify", input: "muda o currículo pra dia 1 de março", expected: [{ type: "edit_task", shouldHave: ["date"] }] },
  { id: "task-mod-04", category: "task-modify", input: "tarefa do mercado é prioridade alta", expected: [{ type: "edit_task", must: { priority: "high" } }] },
  { id: "task-mod-05", category: "task-modify", input: "desmarca a tarefa do relatório", expected: [{ type: "undo_task" }] },
  { id: "task-mod-06", category: "task-modify", input: "apaga a última tarefa", expected: [{ type: "delete_task" }], note: "Caso real Thiago." },
  { id: "task-mod-07", category: "task-modify", input: "lista todas as tarefas", expected: [{ type: "list_today", must: { filter: "tasks" } }] },
  { id: "task-mod-08", category: "task-modify", input: "quais tarefas tenho hoje?", expected: [{ type: "list_today", must: { filter: "tasks", date: "today" } }] },
  { id: "task-mod-09", category: "task-modify", input: "fiz a tarefa de comprar pão", expected: [{ type: "complete_task" }] },
  { id: "task-mod-10", category: "task-modify", input: "Coloque essas tarefas dentro de um ícone chamado casa", expected: [{ type: "chat", responseMatches: /agrupar|categoria|grupo|pasta|projeto/i }], note: "F7 — não é admin_todo. Bot deve responder via chat (feature não existe)." },
];
