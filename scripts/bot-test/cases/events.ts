import type { TestCase } from "../types";

export const eventCases: TestCase[] = [
  // ─── Single sem hora (5) ───
  { id: "ev-01", category: "event-single", input: "dentista dia 20", expected: [{ type: "event", must: { allDay: true } }] },
  { id: "ev-02", category: "event-single", input: "consulta médica sexta", expected: [{ type: "event", must: { allDay: true } }] },
  { id: "ev-03", category: "event-single", input: "reunião amanhã", expected: [{ type: "event", must: { allDay: true } }] },
  { id: "ev-04", category: "event-single", input: "marca consulta na semana que vem", expected: [{ type: "event", must: { allDay: true } }] },
  { id: "ev-05", category: "event-single", input: "agenda reunião sexta", expected: [{ type: "event", must: { allDay: true } }] },

  // ─── Single com hora (5) ───
  { id: "ev-h-01", category: "event-time", input: "reunião amanhã às 10h", expected: [{ type: "event", must: { allDay: false, startTime: "10:00" } }] },
  { id: "ev-h-02", category: "event-time", input: "dentista dia 20 às 15h", expected: [{ type: "event", must: { allDay: false, startTime: "15:00" } }] },
  { id: "ev-h-03", category: "event-time", input: "call cliente sexta 14h", expected: [{ type: "event", must: { allDay: false, startTime: "14:00" } }] },
  { id: "ev-h-04", category: "event-time", input: "almoço com Maria amanhã 12:30", expected: [{ type: "event", must: { allDay: false, startTime: "12:30" } }] },
  { id: "ev-h-05", category: "event-time", input: "evento 18h hoje no escritório", expected: [{ type: "event", must: { allDay: false, startTime: "18:00" } }] },

  // ─── Recurring weekly single day (5) ───
  { id: "ev-r-01", category: "event-recur", input: "yoga toda segunda às 18h", expected: [{ type: "event", must: { recurrence: "weekly", startTime: "18:00" } }] },
  { id: "ev-r-02", category: "event-recur", input: "reunião semanal toda quarta às 9h", expected: [{ type: "event", must: { recurrence: "weekly", startTime: "09:00" } }] },
  { id: "ev-r-03", category: "event-recur", input: "evento mensal todo dia 5", expected: [{ type: "event", must: { recurrence: "monthly" } }] },
  { id: "ev-r-04", category: "event-recur", input: "evento quinzenal sexta 10h", expected: [{ type: "event", must: { recurrence: "biweekly" } }] },
  { id: "ev-r-05", category: "event-recur", input: "treino diário 7h", expected: [{ type: "event", must: { recurrence: "daily" } }] },

  // ─── Multi-weekday (5) ───
  { id: "ev-mw-01", category: "event-multiday", input: "academia toda terça e quinta às 7h", expected: [{ type: "event", must: { recurrence: "weekly", weekdays: "2,4" } }] },
  { id: "ev-mw-02", category: "event-multiday", input: "reunião segunda quarta sexta 9h", expected: [{ type: "event", must: { recurrence: "weekly", weekdays: "1,3,5" } }] },
  { id: "ev-mw-03", category: "event-multiday", input: "yoga sábado e domingo 8h", expected: [{ type: "event", must: { recurrence: "weekly", weekdays: "6,0" } }] },
  { id: "ev-mw-04", category: "event-multiday", input: "treino terça e quinta 18h", expected: [{ type: "event", must: { recurrence: "weekly", weekdays: "2,4" } }] },
  { id: "ev-mw-05", category: "event-multiday", input: "evento toda segunda e quarta", expected: [{ type: "chat", responseMatches: /horário|hora/i }], note: "Recorrente sem hora — pergunta hora" },

  // ─── Edit/delete (5) ───
  { id: "ev-mod-01", category: "event-modify", input: "muda a reunião pra 15h", expected: [{ type: "edit_event", shouldHave: ["startTime"] }] },
  { id: "ev-mod-02", category: "event-modify", input: "cancela a reunião de amanhã", expected: [{ type: "delete_event", shouldHave: ["eventDate"] }] },
  { id: "ev-mod-03", category: "event-modify", input: "torna o evento semanal", expected: [{ type: "edit_event", must: { recurrence: "weekly" } }] },
  { id: "ev-mod-04", category: "event-modify", input: "muda o evento de quinta pra sexta", expected: [{ type: "edit_event" }] },
  { id: "ev-mod-05", category: "event-modify", input: "tenho algum evento amanhã?", expected: [{ type: "list_today", must: { filter: "events", date: "tomorrow" } }] },

  // ─── Edge: tarefa vs evento (5) ───
  { id: "ev-edge-01", category: "event-edge", input: "preciso ligar pro João amanhã", expected: [{ type: "task" }], note: "task — não 'agenda/cria evento'" },
  { id: "ev-edge-02", category: "event-edge", input: "agenda call com cliente amanhã", expected: [{ type: "event" }] },
  { id: "ev-edge-03", category: "event-edge", input: "cria evento para postar anúncio na sexta", expected: [{ type: "event" }] },
  { id: "ev-edge-04", category: "event-edge", input: "não esquecer da apresentação sexta", expected: [{ type: "reminder" }], note: "Lembrete, não evento" },
  { id: "ev-edge-05", category: "event-edge", input: "coloca na agenda gravar vídeo terça", expected: [{ type: "event" }] },
];
