import type { TestCase } from "../types";

/**
 * Casos de teste para intent `transfer` — movimentação entre contas.
 * Transferência NUNCA deve virar expense/income. Quando faltar conta de origem
 * ou destino, deve cair em "chat" pedindo o que falta.
 */
export const transferCases: TestCase[] = [
  // ─── Transferências completas (12) — fromAccount + toAccount + valor ───
  {
    id: "tr-01",
    category: "transfer-complete",
    input: "transferi 500 do Nubank pro C6",
    expected: [
      {
        type: "transfer",
        must: { amount: 500 },
        shouldHave: ["fromAccount", "toAccount"],
      },
    ],
  },
  {
    id: "tr-02",
    category: "transfer-complete",
    input: "passei 200 da Carteira pra Poupança",
    expected: [
      { type: "transfer", must: { amount: 200 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-03",
    category: "transfer-complete",
    input: "movi 1000 do Itaú pro Inter",
    expected: [
      { type: "transfer", must: { amount: 1000 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-04",
    category: "transfer-complete",
    input: "transferência de 350 do Bradesco para Nubank",
    expected: [
      { type: "transfer", must: { amount: 350 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-05",
    category: "transfer-complete",
    input: "tirei 800 da poupança e mandei pra conta corrente",
    expected: [
      { type: "transfer", must: { amount: 800 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-06",
    category: "transfer-complete",
    input: "passei 1500 da conta principal pro investimento",
    expected: [
      { type: "transfer", must: { amount: 1500 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-07",
    category: "transfer-complete",
    input: "transferi R$ 250,50 do Nubank para o C6 Bank",
    expected: [
      { type: "transfer", must: { amount: 250.5 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-08",
    category: "transfer-complete",
    input: "movi 75 da carteira para o Nubank ontem",
    expected: [
      {
        type: "transfer",
        must: { amount: 75 },
        shouldHave: ["fromAccount", "toAccount", "date"],
      },
    ],
  },
  {
    id: "tr-09",
    category: "transfer-complete",
    input: "passei 400 da minha conta PJ para a PF",
    expected: [
      { type: "transfer", must: { amount: 400 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-10",
    category: "transfer-complete",
    input: "transferi 60 reais do meu Inter para o cofre",
    expected: [
      { type: "transfer", must: { amount: 60 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-11",
    category: "transfer-complete",
    input: "do Nubank pro C6 mandei 1200",
    expected: [
      { type: "transfer", must: { amount: 1200 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },
  {
    id: "tr-12",
    category: "transfer-complete",
    input: "transfere 300 do Itaú pra poupança",
    expected: [
      { type: "transfer", must: { amount: 300 }, shouldHave: ["fromAccount", "toAccount"] },
    ],
  },

  // ─── Falta info → chat pedindo o que falta (5) ───
  {
    id: "tr-miss-01",
    category: "transfer-missing",
    input: "transferi 500 pro Nubank",
    expected: [{ type: "chat", responseMatches: /qual|de onde|origem|saiu/i }],
    note: "Falta fromAccount — bot deve perguntar de qual conta saiu",
  },
  {
    id: "tr-miss-02",
    category: "transfer-missing",
    input: "transferi 300 do Itaú",
    expected: [{ type: "chat", responseMatches: /qual|destino|para onde|para qual/i }],
    note: "Falta toAccount — bot deve perguntar para qual conta foi",
  },
  {
    id: "tr-miss-03",
    category: "transfer-missing",
    input: "fiz uma transferência",
    expected: [{ type: "chat", responseMatches: /quanto|valor|qual conta/i }],
    note: "Falta tudo — bot deve perguntar valor e contas",
  },
  {
    id: "tr-miss-04",
    category: "transfer-missing",
    input: "transferi do Nubank para o C6",
    expected: [{ type: "chat", responseMatches: /quanto|valor/i }],
    note: "Falta valor",
  },
  {
    id: "tr-miss-05",
    category: "transfer-missing",
    input: "movimenta dinheiro entre minhas contas",
    expected: [{ type: "chat", responseMatches: /quanto|qual conta|valor/i }],
    note: "Comando vago — bot pede detalhes",
  },

  // ─── Anti-pattern: NÃO virar expense/income (5) ───
  {
    id: "tr-not-exp-01",
    category: "transfer-not-expense",
    input: "transferi 200 do Nubank pra Poupança",
    expected: [{ type: "transfer", must: { amount: 200 } }],
    note: "Não pode virar expense — é movimentação interna",
  },
  {
    id: "tr-not-exp-02",
    category: "transfer-not-expense",
    input: "passei 1000 da PF para a PJ",
    expected: [{ type: "transfer", must: { amount: 1000 } }],
    note: "Não pode virar expense nem income",
  },
  {
    id: "tr-not-exp-03",
    category: "transfer-not-expense",
    input: "movi 500 da poupança pra corrente",
    expected: [{ type: "transfer", must: { amount: 500 } }],
  },
  {
    id: "tr-not-exp-04",
    category: "transfer-not-expense",
    input: "tirei 300 do investimento e botei na conta",
    expected: [{ type: "transfer", must: { amount: 300 } }],
    note: "Tirou de uma e pôs em outra = transfer (não receita)",
  },
  {
    id: "tr-not-exp-05",
    category: "transfer-not-expense",
    input: "saquei 100 da poupança pra corrente",
    expected: [{ type: "transfer", must: { amount: 100 } }],
    note: "Saque entre contas = transfer (não expense)",
  },

  // ─── Edge cases (3) ───
  {
    id: "tr-edge-01",
    category: "transfer-edge",
    input: "transferi 500 do nubank pro próprio nubank",
    expected: [{ type: "chat", responseMatches: /mesma|igual|conta diferente/i }],
    note: "Mesma conta — bot deve avisar (validação no backend rejeita)",
  },
  {
    id: "tr-edge-02",
    category: "transfer-edge",
    input: "transferi -100 do Nubank pro C6",
    expected: [{ type: "chat", responseMatches: /valor|positivo|inválido/i }],
    note: "Valor negativo — bot deve pedir valor válido",
  },
  {
    id: "tr-edge-03",
    category: "transfer-edge",
    input: "saquei 200 do caixa eletrônico",
    expected: [{ type: "expense", must: { amount: 200 } }],
    note: "Saque de ATM (sem destino interno) = expense, NÃO transfer",
  },
];
