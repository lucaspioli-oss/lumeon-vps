import type { TestCase } from "../types";

export const reminderCases: TestCase[] = [
  // ─── Criação (10) ───
  { id: "rem-01", category: "reminder-create", input: "me lembra de pagar o aluguel dia 10", expected: [{ type: "reminder", shouldHave: ["dueDate"] }] },
  { id: "rem-02", category: "reminder-create", input: "conta de luz 150 reais vence dia 20", expected: [{ type: "reminder", must: { amount: 150 }, shouldHave: ["dueDate"] }] },
  { id: "rem-03", category: "reminder-create", input: "lembrete pra ligar pro dentista amanhã", expected: [{ type: "reminder", shouldHave: ["dueDate"] }] },
  { id: "rem-04", category: "reminder-create", input: "não esquecer de comprar remédio", expected: [{ type: "reminder" }] },
  { id: "rem-05", category: "reminder-create", input: "me lembre de buscar encomenda sexta", expected: [{ type: "reminder", shouldHave: ["dueDate"] }] },
  { id: "rem-06", category: "reminder-create", input: "boleto da escola 800 dia 5", expected: [{ type: "reminder", must: { amount: 800 } }] },
  { id: "rem-07", category: "reminder-create", input: "lembra de levar carro na revisão dia 25", expected: [{ type: "reminder" }] },
  { id: "rem-08", category: "reminder-create", input: "fatura do cartão dia 15", expected: [{ type: "reminder" }] },
  { id: "rem-09", category: "reminder-create", input: "me lembra de ligar pra Maria", expected: [{ type: "reminder" }] },
  { id: "rem-10", category: "reminder-create", input: "não posso esquecer da reunião sexta", expected: [{ type: "reminder" }] },

  // ─── Edit/Resolve/Delete (10) ───
  { id: "rem-mod-01", category: "reminder-modify", input: "muda a data do aluguel pra dia 20", expected: [{ type: "edit_reminder", shouldHave: ["dueDate"] }] },
  { id: "rem-mod-02", category: "reminder-modify", input: "altera o valor do lembrete pra 200", expected: [{ type: "edit_reminder", must: { amount: 200 } }] },
  { id: "rem-mod-03", category: "reminder-modify", input: "exclui o lembrete do dentista", expected: [{ type: "delete_reminder" }] },
  { id: "rem-mod-04", category: "reminder-modify", input: "apaga aquele lembrete", expected: [{ type: "delete_reminder" }] },
  { id: "rem-mod-05", category: "reminder-modify", input: "paguei o aluguel", expected: [{ type: "resolve_reminder" }] },
  { id: "rem-mod-06", category: "reminder-modify", input: "já resolvi o lembrete do dentista", expected: [{ type: "resolve_reminder" }] },
  { id: "rem-mod-07", category: "reminder-modify", input: "adiciona na descrição do lembrete dentista: levar raio-x", expected: [{ type: "edit_reminder", shouldHave: ["note"] }] },
  { id: "rem-mod-08", category: "reminder-modify", input: "exclui o lembrete do dia 2 de março", expected: [{ type: "delete_reminder", shouldHave: ["dueDate"] }] },
  { id: "rem-mod-09", category: "reminder-modify", input: "já fiz aquilo", expected: [{ type: "resolve_reminder" }] },
  { id: "rem-mod-10", category: "reminder-modify", input: "muda o valor da conta de luz pra 180", expected: [{ type: "edit_reminder", must: { amount: 180 } }] },
];
