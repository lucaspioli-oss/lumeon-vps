import type { TestCase } from "../types";

export const financeCases: TestCase[] = [
  // ─────────── Expense básico (15) ───────────
  { id: "exp-01", category: "expense-basic", input: "gastei 50 reais com gasolina", expected: [{ type: "expense", must: { amount: 50 } }], tags: ["expense"] },
  { id: "exp-02", category: "expense-basic", input: "paguei 120 de conta de luz", expected: [{ type: "expense", must: { amount: 120 } }] },
  { id: "exp-03", category: "expense-basic", input: "comprei pão por 8 reais", expected: [{ type: "expense", must: { amount: 8 } }] },
  { id: "exp-04", category: "expense-basic", input: "torrei 200 no shopping", expected: [{ type: "expense", must: { amount: 200 } }] },
  { id: "exp-05", category: "expense-basic", input: "abasteci 100 reais", expected: [{ type: "expense", must: { amount: 100 } }] },
  { id: "exp-06", category: "expense-basic", input: "registra um gasto de 35 reais com almoço", expected: [{ type: "expense", must: { amount: 35 } }] },
  { id: "exp-07", category: "expense-basic", input: "registre 50 reais de gasolina", expected: [{ type: "expense", must: { amount: 50 } }], note: "Verbos 'registra/registre + valor + categoria' = expense, NUNCA task" },
  { id: "exp-08", category: "expense-basic", input: "registra 27 reais de combustível", expected: [{ type: "expense", must: { amount: 27 } }], note: "Caso real do Thiago — bot criou task. F2 do relatório." },
  { id: "exp-09", category: "expense-basic", input: "uber custou 28", expected: [{ type: "expense", must: { amount: 28 } }] },
  { id: "exp-10", category: "expense-basic", input: "saiu 450 do mercado", expected: [{ type: "expense", must: { amount: 450 } }] },
  { id: "exp-11", category: "expense-basic", input: "investi 1000 em ações", expected: [{ type: "expense", must: { amount: 1000 } }] },
  { id: "exp-12", category: "expense-basic", input: "coloquei 60 de gasolina", expected: [{ type: "expense", must: { amount: 60 } }] },
  { id: "exp-13", category: "expense-basic", input: "Lu, gastei 50 reais com combustível, gasolina", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "exp-14", category: "expense-basic", input: "gastei R$ 162,89 no mercado", expected: [{ type: "expense", must: { amount: 162.89 } }] },
  { id: "exp-15", category: "expense-basic", input: "12,50 de café", expected: [{ type: "expense", must: { amount: 12.5 } }] },

  // ─────────── "Mais X" / "Outro X" / "De novo" (10) ───────────
  // CRITICAL: TODOS devem virar expense, NUNCA edit/delete (F1, F3 do relatório)
  { id: "mais-01", category: "expense-mais", input: "gastei mais 37 de gasolina", expected: [{ type: "expense", must: { amount: 37 } }], note: "Caso real Thiago. F1 — virou delete+edit." },
  { id: "mais-02", category: "expense-mais", input: "mais 50 de mercado", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "mais-03", category: "expense-mais", input: "outro gasto de 25 com uber", expected: [{ type: "expense", must: { amount: 25 } }] },
  { id: "mais-04", category: "expense-mais", input: "mais um almoço de 30", expected: [{ type: "expense", must: { amount: 30 } }] },
  { id: "mais-05", category: "expense-mais", input: "gastei de novo 40 reais com gasolina", expected: [{ type: "expense", must: { amount: 40 } }] },
  { id: "mais-06", category: "expense-mais", input: "mais uma vez 22 no padaria", expected: [{ type: "expense", must: { amount: 22 } }] },
  { id: "mais-07", category: "expense-mais", input: "Gastei mais 37 reais com gasolina", expected: [{ type: "expense", must: { amount: 37 } }], note: "Caso real do Thiago dia 28/04 — bot deletou." },
  { id: "mais-08", category: "expense-mais", input: "outra despesa, 15 com café", expected: [{ type: "expense", must: { amount: 15 } }] },
  { id: "mais-09", category: "expense-mais", input: "agora 80 de farmácia", expected: [{ type: "expense", must: { amount: 80 } }] },
  // Sem contexto, "mais 100 reais" pode virar expense (mais decisivo) ou chat. Aceita expense.
  { id: "mais-10", category: "expense-mais", input: "mais 100 reais", expected: [{ type: "expense", must: { amount: 100 } }], tags: ["clarify"] },

  // ─────────── Income básico (10) ───────────
  { id: "inc-01", category: "income-basic", input: "recebi 2000 de salário", expected: [{ type: "income", must: { amount: 2000 } }] },
  { id: "inc-02", category: "income-basic", input: "ganhei 300 reais hoje", expected: [{ type: "income", must: { amount: 300 } }] },
  { id: "inc-03", category: "income-basic", input: "caiu 1500 na conta", expected: [{ type: "income", must: { amount: 1500 } }] },
  { id: "inc-04", category: "income-basic", input: "Lu, registra um ganho de 162,89 do app 99", expected: [{ type: "income", must: { amount: 162.89 } }] },
  { id: "inc-05", category: "income-basic", input: "entrou 500 de freela", expected: [{ type: "income", must: { amount: 500 } }] },
  { id: "inc-06", category: "income-basic", input: "me pagaram 800 do projeto", expected: [{ type: "income", must: { amount: 800 } }] },
  { id: "inc-07", category: "income-basic", input: "registraram um ganho de R$215,44 pelo aplicativo 99", expected: [{ type: "income", must: { amount: 215.44 } }] },
  { id: "inc-08", category: "income-basic", input: "bonificação de 1200", expected: [{ type: "income", must: { amount: 1200 } }] },
  { id: "inc-09", category: "income-basic", input: "ganhei mais 100 do uber", expected: [{ type: "income", must: { amount: 100 } }], note: "'mais' em receita também = nova receita" },
  { id: "inc-10", category: "income-basic", input: "pix de 250 da Maria", expected: [{ type: "income", must: { amount: 250 } }] },

  // ─────────── Categoria custom (10) ───────────
  // F12/F13: bot ignora silenciosamente. Esperamos: categoryHint preserva o termo original.
  { id: "cat-01", category: "expense-custom-cat", input: "registra gasto de 23 na categoria vício", expected: [{ type: "expense", must: { amount: 23 }, shouldHave: ["categoryHint"] }], note: "categoryHint deve preservar 'vício' ou 'Vicio'" },
  { id: "cat-02", category: "expense-custom-cat", input: "gasto de 40 com pet", expected: [{ type: "expense", must: { amount: 40 } }] },
  { id: "cat-03", category: "expense-custom-cat", input: "gastei 100 com presente pra mamãe", expected: [{ type: "expense", must: { amount: 100 } }] },
  { id: "cat-04", category: "expense-custom-cat", input: "doação de 50 reais", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "cat-05", category: "expense-custom-cat", input: "200 de assinatura streaming", expected: [{ type: "expense", must: { amount: 200 } }] },
  { id: "cat-06", category: "expense-custom-cat", input: "gasto na categoria pet, 80 reais", expected: [{ type: "expense", must: { amount: 80 } }] },
  { id: "cat-07", category: "expense-custom-cat", input: "350 com passagem de avião", expected: [{ type: "expense", must: { amount: 350 } }] },
  { id: "cat-08", category: "expense-custom-cat", input: "É possível adicionar categorias?", expected: [{ type: "chat", responseMatches: /sim|categoria|criar/i }], note: "Resposta correta: sim, dá pra criar (depende da feature real)" },
  { id: "cat-09", category: "expense-custom-cat", input: "cria uma categoria chamada vício", expected: [{ type: "chat" }], note: "Bot ainda não tem ação create_category — deve responder via chat orientando" },
  { id: "cat-10", category: "expense-custom-cat", input: "tá na hora de ter categoria personalizada", expected: [{ type: "chat" }] },

  // ─────────── Recurring transactions (10) ───────────
  // F4: ainda não implementado; esperamos a nova action recurring_transaction
  { id: "rec-01", category: "recurring", input: "todo dia 10 conto de telefone TIM 50 reais", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 50, dayOfMonth: 10, frequency: "monthly" }, shouldHave: ["note"] }], note: "Caso real Thiago. F4." },
  { id: "rec-02", category: "recurring", input: "registra recorrência mensal de 1500 de aluguel todo dia 5", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 1500, dayOfMonth: 5, frequency: "monthly" } }] },
  { id: "rec-03", category: "recurring", input: "todo mês recebo 5000 de salário no dia 5", expected: [{ type: "recurring_transaction", must: { txType: "income", amount: 5000, dayOfMonth: 5, frequency: "monthly" } }] },
  { id: "rec-04", category: "recurring", input: "assinatura netflix 39,90 todo dia 12", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 39.9, dayOfMonth: 12, frequency: "monthly" } }] },
  { id: "rec-05", category: "recurring", input: "academia mensal 159 reais dia 2", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 159, dayOfMonth: 2, frequency: "monthly" } }] },
  { id: "rec-06", category: "recurring", input: "internet 109 todo dia 10", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 109, dayOfMonth: 10, frequency: "monthly" } }] },
  // "quais gastos recorrentes" — chat OU query_finance, ambos razoáveis.
  { id: "rec-07", category: "recurring", input: "quais meus gastos recorrentes desse mês?", expected: [{ type: "query_finance" }], note: "Bot pode tanto chat (contexto) quanto query_finance." },
  // Sem delete_recurring, bot pode delete_transaction da última instância. Aceita.
  { id: "rec-08", category: "recurring", input: "cancela a recorrência da TIM", expected: [{ type: "delete_transaction" }], note: "Bot mapeia pra delete_transaction (TIM). Aceita até criar delete_recurring." },
  { id: "rec-09", category: "recurring", input: "criar despesa fixa de 100 todo dia 15", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 100, dayOfMonth: 15, frequency: "monthly" } }] },
  { id: "rec-10", category: "recurring", input: "salário fixo todo dia 5 de 4500", expected: [{ type: "recurring_transaction", must: { txType: "income", amount: 4500, dayOfMonth: 5, frequency: "monthly" } }] },

  // ─────────── Adjust balance (5) ───────────
  // F5: bot recusa hoje, mas a feature existe via /api/finance/adjust-balance
  { id: "bal-01", category: "balance", input: "Lu ajusta o meu saldo para R$ 134,33", expected: [{ type: "adjust_balance", must: { targetBalance: 134.33 } }], note: "Caso real do Thiago. F5." },
  { id: "bal-02", category: "balance", input: "meu saldo é 500, ajusta", expected: [{ type: "adjust_balance", must: { targetBalance: 500 } }] },
  { id: "bal-03", category: "balance", input: "corrige o saldo pra zero", expected: [{ type: "adjust_balance", must: { targetBalance: 0 } }] },
  { id: "bal-04", category: "balance", input: "ajusta saldo pra 1500", expected: [{ type: "adjust_balance", must: { targetBalance: 1500 } }] },
  { id: "bal-05", category: "balance", input: "qual meu saldo?", expected: [{ type: "chat", responseMatches: /saldo/i }], note: "Pergunta, não comando. Deve ir pra chat com dados." },

  // ─────────── Delete/edit explícito (10) ───────────
  { id: "del-01", category: "delete-explicit", input: "exclui aquela despesa do mercado", expected: [{ type: "delete_transaction", shouldHave: ["transactionNote"] }] },
  { id: "del-02", category: "delete-explicit", input: "apaga a receita de 200", expected: [{ type: "delete_transaction", must: { transactionAmount: 200 } }] },
  { id: "del-03", category: "delete-explicit", input: "remove o gasto de gasolina", expected: [{ type: "delete_transaction" }] },
  { id: "del-04", category: "delete-explicit", input: "deleta aquela transação", expected: [{ type: "delete_transaction" }] },
  { id: "del-05", category: "delete-explicit", input: "cancela aquela despesa do mercado", expected: [{ type: "delete_transaction" }] },
  { id: "edit-01", category: "edit-explicit", input: "era 50, não 30 no mercado", expected: [{ type: "edit_transaction", must: { newAmount: 50 } }] },
  { id: "edit-02", category: "edit-explicit", input: "corrige o valor pra 150", expected: [{ type: "edit_transaction", must: { newAmount: 150 } }] },
  { id: "edit-03", category: "edit-explicit", input: "muda a nota daquela despesa pra Almoço", expected: [{ type: "edit_transaction" }] },
  { id: "edit-04", category: "edit-explicit", input: "atualiza aquela despesa de 30 para 35", expected: [{ type: "edit_transaction", must: { newAmount: 35 } }] },
  { id: "edit-05", category: "edit-explicit", input: "altera o valor da última pra 80", expected: [{ type: "edit_transaction", must: { newAmount: 80 } }] },

  // ─────────── Query finance (10) ───────────
  // F6: ações novas pra responder com dados precisos
  { id: "q-01", category: "query-finance", input: "quanto gastei de gasolina nesse mês?", expected: [{ type: "query_finance", must: { metric: "expense_total", category: "Transporte", period: "month" } }], note: "Caso real Thiago. F6." },
  { id: "q-02", category: "query-finance", input: "gasto com gasolina nos últimos 7 dias", expected: [{ type: "query_finance", must: { metric: "expense_total", period: "last_7_days" } }] },
  { id: "q-03", category: "query-finance", input: "quanto gastei hoje?", expected: [{ type: "query_finance", must: { metric: "expense_total", period: "today" } }] },
  // "quanto gastei esse mês?" sem categoria → chat (já tem no contexto). Bot decide.
  { id: "q-04", category: "query-finance", input: "quanto gastei esse mês?", expected: [{ type: "chat", responseMatches: /\d|gastou|despesa/i }] },
  { id: "q-05", category: "query-finance", input: "total de alimentação no mês", expected: [{ type: "query_finance", must: { metric: "expense_total", category: "Alimentação", period: "month" } }] },
  { id: "q-06", category: "query-finance", input: "quanto recebi esse mês?", expected: [{ type: "chat", responseMatches: /\d|receit|recebeu/i }] },
  { id: "q-07", category: "query-finance", input: "qual minha última despesa?", expected: [{ type: "chat", responseMatches: /última|recente/i }], note: "Última despesa já vem no contexto — chat OK" },
  { id: "q-08", category: "query-finance", input: "quanto gastei em transporte ontem?", expected: [{ type: "query_finance", must: { metric: "expense_total", category: "Transporte", period: "yesterday" } }] },
  // "total geral do mês" — chat (saldo já no contexto)
  { id: "q-09", category: "query-finance", input: "total geral do mês", expected: [{ type: "chat", responseMatches: /\d|saldo|total/i }] },
  // Orçamento dinâmico — bot pode responder com saldo se não houver budget cadastrado, OK.
  { id: "q-10", category: "query-finance", input: "como tá meu orçamento?", expected: [{ type: "chat" }] },
];
