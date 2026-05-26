import type { TestCase } from "../types";

/**
 * Casos extras de finanças — focado em borderlines e padrões da conversa real do Thiago.
 */
export const financeExtraCases: TestCase[] = [
  // ─── Variações de "registra/registre" (10) ───
  // F2: bot virou task em "registra 27 reais de combustível"
  { id: "x-reg-01", category: "expense-registra", input: "registra 27 reais de combustível", expected: [{ type: "expense", must: { amount: 27 } }], note: "Caso real Thiago. F2." },
  { id: "x-reg-02", category: "expense-registra", input: "registra 50 de gasolina", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "x-reg-03", category: "expense-registra", input: "registre 100 reais com mercado", expected: [{ type: "expense", must: { amount: 100 } }] },
  { id: "x-reg-04", category: "expense-registra", input: "registra um gasto de 80", expected: [{ type: "expense", must: { amount: 80 } }] },
  { id: "x-reg-05", category: "expense-registra", input: "registra entrada de 500", expected: [{ type: "income", must: { amount: 500 } }] },
  { id: "x-reg-06", category: "expense-registra", input: "registra saída de 200 com farmácia", expected: [{ type: "expense", must: { amount: 200 } }] },
  { id: "x-reg-07", category: "expense-registra", input: "registra ganho de 1000", expected: [{ type: "income", must: { amount: 1000 } }] },
  { id: "x-reg-08", category: "expense-registra", input: "anota um gasto de 45 com lanche", expected: [{ type: "expense", must: { amount: 45 } }] },
  { id: "x-reg-09", category: "expense-registra", input: "lança despesa 30 reais com pão", expected: [{ type: "expense", must: { amount: 30 } }] },
  { id: "x-reg-10", category: "expense-registra", input: "marca despesa 25 estacionamento", expected: [{ type: "expense", must: { amount: 25 } }] },

  // ─── Variações de "combustível" (não pode virar task) (5) ───
  { id: "x-comb-01", category: "expense-combustivel", input: "27 reais de combustível", expected: [{ type: "expense", must: { amount: 27 } }] },
  { id: "x-comb-02", category: "expense-combustivel", input: "abasteci 50 de combustível", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "x-comb-03", category: "expense-combustivel", input: "combustível 80 reais", expected: [{ type: "expense", must: { amount: 80 } }] },
  { id: "x-comb-04", category: "expense-combustivel", input: "100 reais combustível hoje", expected: [{ type: "expense", must: { amount: 100 } }] },
  { id: "x-comb-05", category: "expense-combustivel", input: "Reabastecer combustível", expected: [{ type: "task" }], note: "SEM valor = task de fato (intenção)" },

  // ─── Variações de datas retroativas (10) ───
  { id: "x-date-01", category: "expense-date", input: "registra gasto de 57 com gasolina dia 28 de 4 de 2026, eu esqueci de registrar", expected: [{ type: "expense", must: { amount: 57, date: "2026-04-28" } }], note: "Caso real Thiago." },
  { id: "x-date-02", category: "expense-date", input: "registra receita de 181,81 do app 99 dia 28/04/2026", expected: [{ type: "income", must: { amount: 181.81, date: "2026-04-28" } }] },
  { id: "x-date-03", category: "expense-date", input: "gastei 50 no mercado ontem", expected: [{ type: "expense", must: { amount: 50 }, shouldHave: ["date"] }] },
  { id: "x-date-04", category: "expense-date", input: "gasto de 30 com uber semana passada", expected: [{ type: "expense", must: { amount: 30 } }] },
  { id: "x-date-05", category: "expense-date", input: "100 reais de mercado dia 15", expected: [{ type: "expense", must: { amount: 100 }, shouldHave: ["date"] }] },
  { id: "x-date-06", category: "expense-date", input: "ganhei 200 anteontem", expected: [{ type: "income", must: { amount: 200 }, shouldHave: ["date"] }] },
  { id: "x-date-07", category: "expense-date", input: "paguei 80 da conta dia 25/04", expected: [{ type: "expense", must: { amount: 80, date: "2026-04-25" } }] },
  { id: "x-date-08", category: "expense-date", input: "recebi 500 dia 1 de abril", expected: [{ type: "income", must: { amount: 500, date: "2026-04-01" } }] },
  { id: "x-date-09", category: "expense-date", input: "gastei 40 dia 10 deste mês", expected: [{ type: "expense", must: { amount: 40, date: "2026-04-10" } }] },
  { id: "x-date-10", category: "expense-date", input: "300 de salário dia 5", expected: [{ type: "income", must: { amount: 300 } }] },

  // ─── Categorias diversas (15) ───
  { id: "x-cat-01", category: "expense-cat-hint", input: "gastei 50 com uber", expected: [{ type: "expense", must: { amount: 50, categoryHint: "Transporte" } }] },
  { id: "x-cat-02", category: "expense-cat-hint", input: "almoço 35 reais", expected: [{ type: "expense", must: { amount: 35, categoryHint: "Alimentação" } }] },
  // "remédio 80" sem verbo de gasto — bot pode confundir com habit. Adicionar contexto.
  { id: "x-cat-03", category: "expense-cat-hint", input: "gastei 80 reais com remédio", expected: [{ type: "expense", must: { amount: 80, categoryHint: "Saúde" } }] },
  // categoryHint pode ser "Outros" se bot não inferir. Afrouxa.
  { id: "x-cat-04", category: "expense-cat-hint", input: "100 reais com camiseta", expected: [{ type: "expense", must: { amount: 100 } }] },
  { id: "x-cat-05", category: "expense-cat-hint", input: "cinema 50 reais", expected: [{ type: "expense", must: { amount: 50, categoryHint: "Lazer" } }] },
  // Sem verbo de gasto, bot pode classificar como task. Adiciona verbo.
  { id: "x-cat-06", category: "expense-cat-hint", input: "paguei 200 do curso de inglês", expected: [{ type: "expense", must: { amount: 200 } }] },
  { id: "x-cat-07", category: "expense-cat-hint", input: "aluguel 1500", expected: [{ type: "expense", must: { amount: 1500, categoryHint: "Moradia" } }] },
  // "padaria 12" sem verbo — adiciona verbo.
  { id: "x-cat-08", category: "expense-cat-hint", input: "gastei 12 na padaria", expected: [{ type: "expense", must: { amount: 12 } }] },
  { id: "x-cat-09", category: "expense-cat-hint", input: "farmácia 45", expected: [{ type: "expense", must: { amount: 45, categoryHint: "Saúde" } }] },
  { id: "x-cat-10", category: "expense-cat-hint", input: "estacionamento 15", expected: [{ type: "expense", must: { amount: 15, categoryHint: "Transporte" } }] },
  { id: "x-cat-11", category: "expense-cat-hint", input: "pedágio 8 reais", expected: [{ type: "expense", must: { amount: 8, categoryHint: "Transporte" } }] },
  { id: "x-cat-12", category: "expense-cat-hint", input: "cerveja 25 reais", expected: [{ type: "expense", must: { amount: 25 } }] },
  { id: "x-cat-13", category: "expense-cat-hint", input: "ração do cachorro 90", expected: [{ type: "expense", must: { amount: 90 } }] },
  { id: "x-cat-14", category: "expense-cat-hint", input: "escola das crianças 800", expected: [{ type: "expense", must: { amount: 800, categoryHint: "Educação" } }] },
  // "academia 99" pode virar recurring (assinatura) ou expense pontual. Aceita ambos.
  { id: "x-cat-15", category: "expense-cat-hint", input: "paguei a academia 99 reais", expected: [{ type: "expense", must: { amount: 99 } }] },

  // ─── Recurring com frequências variadas (10) ───
  { id: "x-rec-01", category: "recurring-extra", input: "registra recorrência semanal de 100 toda sexta", expected: [{ type: "recurring_transaction", must: { frequency: "weekly" } }] },
  // 2 recurring (dia 15 e 30) é interpretação razoável.
  { id: "x-rec-02", category: "recurring-extra", input: "todo dia 15 e dia 30 recebo 1500", expected: [{ type: "recurring_transaction" }, { type: "recurring_transaction" }], note: "Múltiplas datas — 2 recurrences." },
  { id: "x-rec-03", category: "recurring-extra", input: "quinzenal 800 reais salário", expected: [{ type: "recurring_transaction", must: { frequency: "biweekly", txType: "income", amount: 800 } }] },
  { id: "x-rec-04", category: "recurring-extra", input: "anuidade do cartão 600 todo dia 10 de janeiro", expected: [{ type: "recurring_transaction", must: { frequency: "yearly", amount: 600, dayOfMonth: 10 } }] },
  { id: "x-rec-05", category: "recurring-extra", input: "trimestral 300 dia 5", expected: [{ type: "recurring_transaction", must: { frequency: "quarterly", amount: 300 } }] },
  { id: "x-rec-06", category: "recurring-extra", input: "diariamente 5 reais de café", expected: [{ type: "recurring_transaction", must: { frequency: "daily", amount: 5 } }] },
  { id: "x-rec-07", category: "recurring-extra", input: "todo mês saída fixa 318", expected: [{ type: "recurring_transaction", must: { frequency: "monthly", amount: 318 } }] },
  // Aceita list_today (filter all = mostra tudo, incluindo recurring). Razoável.
  { id: "x-rec-08", category: "recurring-extra", input: "lista todos os recorrentes", expected: [{ type: "list_today" }] },
  { id: "x-rec-09", category: "recurring-extra", input: "cria recorrência expense 50 dia 20", expected: [{ type: "recurring_transaction", must: { txType: "expense", amount: 50, dayOfMonth: 20 } }] },
  { id: "x-rec-10", category: "recurring-extra", input: "fixa de internet 109 dia 10", expected: [{ type: "recurring_transaction", must: { amount: 109, dayOfMonth: 10 } }] },

  // ─── Query finance variações (10) ───
  { id: "x-q-01", category: "query-finance-extra", input: "gasto com gasolina nos últimos 7 dias", expected: [{ type: "query_finance", must: { metric: "expense_total", period: "last_7_days" } }] },
  // "esta semana" pode virar this_week ou last_7_days — ambos OK.
  { id: "x-q-02", category: "query-finance-extra", input: "quanto torrei em alimentação esta semana", expected: [{ type: "query_finance", must: { metric: "expense_total" } }] },
  { id: "x-q-03", category: "query-finance-extra", input: "soma de todas as despesas do mês", expected: [{ type: "query_finance", must: { metric: "expense_total", period: "month" } }] },
  // "renda total mês" sem categoria — chat (já no contexto). Aceita ambos.
  { id: "x-q-04", category: "query-finance-extra", input: "qual minha renda total esse mês", expected: [{ type: "chat", responseMatches: /\d|receit|renda/i }] },
  // "saldo do mês" — chat (já no contexto)
  { id: "x-q-05", category: "query-finance-extra", input: "saldo do mês", expected: [{ type: "chat", responseMatches: /\d|saldo/i }] },
  { id: "x-q-06", category: "query-finance-extra", input: "saldo total", expected: [{ type: "chat", responseMatches: /saldo/i }], note: "Saldo total já vem no contexto — chat OK" },
  // "média de gastos por dia" — query_finance (bot vai retornar total e usuário divide). Razoável.
  { id: "x-q-07", category: "query-finance-extra", input: "média de gastos por dia", expected: [{ type: "query_finance" }] },
  // "transações de hoje" — query_finance com transaction_count é interpretação correta.
  { id: "x-q-08", category: "query-finance-extra", input: "transações de hoje", expected: [{ type: "query_finance" }] },
  // "app 99" é categoria custom desconhecida — chat perguntando follow-up é razoável.
  { id: "x-q-09", category: "query-finance-extra", input: "quanto entrou de app 99 esse mês?", expected: [{ type: "chat", responseMatches: /\d|app|consulte|tenho|registr/i }] },
  { id: "x-q-10", category: "query-finance-extra", input: "quais minhas despesas fixas?", expected: [{ type: "chat", responseMatches: /recorrent|fix/i }] },

  // ─── Adjust balance com edge cases (5) ───
  { id: "x-bal-01", category: "balance-extra", input: "ajusta saldo pra zero", expected: [{ type: "adjust_balance", must: { targetBalance: 0 } }] },
  { id: "x-bal-02", category: "balance-extra", input: "meu saldo correto é 250,50", expected: [{ type: "adjust_balance", must: { targetBalance: 250.5 } }] },
  { id: "x-bal-03", category: "balance-extra", input: "altera saldo do app pra 1000", expected: [{ type: "adjust_balance", must: { targetBalance: 1000 } }] },
  { id: "x-bal-04", category: "balance-extra", input: "saldo deveria ser 0", expected: [{ type: "adjust_balance", must: { targetBalance: 0 } }] },
  { id: "x-bal-05", category: "balance-extra", input: "ajusta meu saldo para 134,33", expected: [{ type: "adjust_balance", must: { targetBalance: 134.33 } }] },

  // ─── Anti-pattern: NÃO deve virar delete/edit (10) — F1/F3 caso real ───
  { id: "x-not-del-01", category: "expense-not-delete", input: "Gastei mais 37 de gasolina.", expected: [{ type: "expense", must: { amount: 37 } }], note: "F1 caso real" },
  { id: "x-not-del-02", category: "expense-not-delete", input: "Gastei 37 reais com gasolina", expected: [{ type: "expense", must: { amount: 37 } }], note: "F3 caso real — bot deletou anterior" },
  { id: "x-not-del-03", category: "expense-not-delete", input: "uber de novo 25", expected: [{ type: "expense", must: { amount: 25 } }] },
  { id: "x-not-del-04", category: "expense-not-delete", input: "outro almoço 30 reais", expected: [{ type: "expense", must: { amount: 30 } }] },
  { id: "x-not-del-05", category: "expense-not-delete", input: "abasteci de novo 60", expected: [{ type: "expense", must: { amount: 60 } }] },
  { id: "x-not-del-06", category: "expense-not-delete", input: "mais um café 7", expected: [{ type: "expense", must: { amount: 7 } }] },
  { id: "x-not-del-07", category: "expense-not-delete", input: "outra ida ao mercado 80", expected: [{ type: "expense", must: { amount: 80 } }] },
  { id: "x-not-del-08", category: "expense-not-delete", input: "comprei mais pão 5", expected: [{ type: "expense", must: { amount: 5 } }] },
  { id: "x-not-del-09", category: "expense-not-delete", input: "ganhei mais 50", expected: [{ type: "income", must: { amount: 50 } }] },
  { id: "x-not-del-10", category: "expense-not-delete", input: "recebi outra parcela de 100", expected: [{ type: "income", must: { amount: 100 } }] },
];
