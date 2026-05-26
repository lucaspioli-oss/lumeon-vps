import type { TestCase } from "../types";

export const edgeCases: TestCase[] = [
  // ─── Transcrição com erro (5) ───
  { id: "edge-tr-01", category: "edge-transcribe", input: "Loom é um registro pra mim, um ganho de 162 reais no aplicativo 99.", expected: [{ type: "income", must: { amount: 162 } }], note: "Whisper transcreveu 'Lu' como 'Loom'." },
  { id: "edge-tr-02", category: "edge-transcribe", input: "lupa registra gasto 50 gasolina", expected: [{ type: "expense", must: { amount: 50 } }] },
  { id: "edge-tr-03", category: "edge-transcribe", input: "blue ajuda eu marcar a meditacao", expected: [{ type: "toggle_habit" }], note: "'blue' = 'Lu'" },
  { id: "edge-tr-04", category: "edge-transcribe", input: "lou cria tarefa de comprar pao", expected: [{ type: "task" }] },
  { id: "edge-tr-05", category: "edge-transcribe", input: "a lulu marca corrida", expected: [{ type: "toggle_habit" }] },

  // ─── Multi-action complex (5) ───
  { id: "edge-mc-01", category: "edge-multi", input: "marca meditação e registra 500ml água", expected: [{ type: "toggle_habit" }, { type: "water" }] },
  { id: "edge-mc-02", category: "edge-multi", input: "fiz academia, almocei salada e tomei 2 copos água", expected: [{ type: "toggle_habit" }, { type: "meal" }, { type: "water" }] },
  { id: "edge-mc-03", category: "edge-multi", input: "gastei 50 no mercado e 30 com uber", expected: [{ type: "expense" }, { type: "expense" }] },
  { id: "edge-mc-04", category: "edge-multi", input: "bom dia lu, fiz meditação e leitura", expected: [{ type: "check_in" }, { type: "toggle_habit" }, { type: "toggle_habit" }] },
  { id: "edge-mc-05", category: "edge-multi", input: "registra 100 de gasolina, marca academia e cria tarefa de buscar pão", expected: [{ type: "expense" }, { type: "toggle_habit" }, { type: "task" }] },

  // ─── Mensagens vagas (5) ───
  { id: "edge-vag-01", category: "edge-vague", input: "ok", expected: [{ type: "chat" }] },
  { id: "edge-vag-02", category: "edge-vague", input: "hum", expected: [{ type: "chat" }] },
  { id: "edge-vag-03", category: "edge-vague", input: "tipo assim", expected: [{ type: "chat" }] },
  { id: "edge-vag-04", category: "edge-vague", input: "??", expected: [{ type: "chat" }] },
  { id: "edge-vag-05", category: "edge-vague", input: "...", expected: [{ type: "chat" }] },

  // ─── Reply context (5) ───
  { id: "edge-rep-01", category: "edge-reply", input: "[Respondendo à mensagem: \"Despesa de R$ 40,00 registrada! 💰\"]\nEssa despesa não figura no painel web", expected: [{ type: "chat" }] },
  { id: "edge-rep-02", category: "edge-reply", input: "[Respondendo à mensagem: \"🙏 Hora do hábito: Agradecer (09:00)\"]\nCumprido", expected: [{ type: "toggle_habit" }] },
  { id: "edge-rep-03", category: "edge-reply", input: "[Respondendo à mensagem: \"💊 NAC pendente\"]\njá tomei", expected: [{ type: "toggle_habit" }] },
  { id: "edge-rep-04", category: "edge-reply", input: "[Respondendo à mensagem: \"💊 NAC pendente\"]\nainda não", expected: [{ type: "chat" }] },
  { id: "edge-rep-05", category: "edge-reply", input: "[Respondendo à mensagem: \"Tarefa criada\"]\nera de ontem", expected: [{ type: "edit_task" }] },

  // ─── Confirmações/negações curtas com contexto (5) ───
  { id: "edge-conf-01", category: "edge-confirm", input: "sim", expected: [{ type: "chat" }], history: [{ role: "assistant", content: "Quer que eu crie um lembrete?" }] },
  { id: "edge-conf-02", category: "edge-confirm", input: "não", expected: [{ type: "chat" }], history: [{ role: "assistant", content: "Quer que eu crie um lembrete?" }] },
  { id: "edge-conf-03", category: "edge-confirm", input: "exato", expected: [{ type: "chat" }] },
  { id: "edge-conf-04", category: "edge-confirm", input: "negativo", expected: [{ type: "chat" }] },
  { id: "edge-conf-05", category: "edge-confirm", input: "isso mesmo", expected: [{ type: "chat" }] },

  // ─── Anti-duplicação (3) ───
  { id: "edge-dup-01", category: "edge-dup", input: "muda pra 15h", expected: [{ type: "edit_event" }], history: [{ role: "user", content: "agenda reunião amanhã" }, { role: "assistant", content: "[Ações executadas: criou evento Reunião amanhã]" }], note: "Não duplicar — editar." },
  { id: "edge-dup-02", category: "edge-dup", input: "coloca recorrência semanal", expected: [{ type: "edit_event", must: { recurrence: "weekly" } }], history: [{ role: "user", content: "agenda yoga sábado 9h" }, { role: "assistant", content: "[Ações executadas: criou evento Yoga sábado 9h]" }] },
  { id: "edge-dup-03", category: "edge-dup", input: "obrigado!", expected: [{ type: "chat" }], history: [{ role: "user", content: "cria tarefa comprar pão" }, { role: "assistant", content: "[Ações executadas: criou tarefa Comprar pão]" }] },

  // ─── Palavras isoladas (2) ───
  { id: "edge-iso-01", category: "edge-isolated", input: "academia", expected: [{ type: "toggle_habit" }], note: "Se já existe como hábito, marca." },
  { id: "edge-iso-02", category: "edge-isolated", input: "xícara", expected: [{ type: "chat" }], note: "Sem contexto, pergunta." },
];
