import type { TestCase } from "../types";

export const chatSupportCases: TestCase[] = [
  // ─── Suporte/login (10) ───
  { id: "sup-01", category: "support", input: "Onde acesso o painel web?", expected: [{ type: "chat", responseMatches: /lumeonapp\.com/i }] },
  { id: "sup-02", category: "support", input: "qual o site?", expected: [{ type: "chat", responseMatches: /lumeonapp\.com/i }] },
  { id: "sup-03", category: "support", input: "como faço login?", expected: [{ type: "chat", responseMatches: /login/i }] },
  { id: "sup-04", category: "support", input: "Não estou conseguindo logar através do telefone", expected: [{ type: "chat", responseMatches: /erro|mensagem|qual|o que/i }], note: "F10 — deve perguntar mensagem de erro, não só dar link" },
  { id: "sup-05", category: "support", input: "Manda o link pra eu baixar o app", expected: [{ type: "chat", responseMatches: /web|navegador|PWA|adicionar à tela|ainda não/i }], note: "F9 — não tem app na loja, deve falar PWA/web" },
  { id: "sup-06", category: "support", input: "Esse link 404", expected: [{ type: "chat" }] },
  { id: "sup-07", category: "support", input: "Não encontro o app na playstore", expected: [{ type: "chat", responseMatches: /web|navegador|PWA|ainda não|loja/i }], note: "F9 — confirma que não tem app de loja" },
  { id: "sup-08", category: "support", input: "tá dando erro no app", expected: [{ type: "chat", responseMatches: /qual|o que|aconteceu|mensagem/i }] },
  { id: "sup-09", category: "support", input: "quero falar com alguém", expected: [{ type: "chat", responseMatches: /wa\.me|suporte|equipe/i }] },
  { id: "sup-10", category: "support", input: "preciso de ajuda", expected: [{ type: "chat" }] },

  // ─── Conhecimento do app (10) ───
  // F8: bot inventa estrutura. Esperamos que use info correta ou redirecione pro suporte.
  { id: "know-01", category: "app-knowledge", input: "onde vejo minhas despesas recorrentes no painel web?", expected: [{ type: "chat", responseMatches: /finança|finance|recorrent/i }], note: "F8 — bot deve indicar página /finance" },
  { id: "know-02", category: "app-knowledge", input: "Estou na sessão Finanças pelo web, mas não vejo gasto recorrente", expected: [{ type: "chat" }], note: "F8 — não deve inventar 'aba específica' que não existe" },
  { id: "know-03", category: "app-knowledge", input: "tem aba de relatório mensal?", expected: [{ type: "chat" }] },
  { id: "know-04", category: "app-knowledge", input: "como funciona o Lumeon?", expected: [{ type: "chat" }] },
  { id: "know-05", category: "app-knowledge", input: "quanto custa?", expected: [{ type: "chat" }] },
  { id: "know-06", category: "app-knowledge", input: "como cancelo minha assinatura?", expected: [{ type: "chat" }] },
  { id: "know-07", category: "app-knowledge", input: "É possível adicionar categorias?", expected: [{ type: "chat", responseMatches: /sim|criar|categoria/i }], note: "F13 — categorias custom existem (Category.userId opcional)" },
  { id: "know-08", category: "app-knowledge", input: "tem dark mode?", expected: [{ type: "chat" }], note: "App é dark-only" },
  { id: "know-09", category: "app-knowledge", input: "posso integrar com meu banco?", expected: [{ type: "chat" }], note: "Pluggy desativado — informar." },
  { id: "know-10", category: "app-knowledge", input: "tem app pra iPhone?", expected: [{ type: "chat", responseMatches: /web|PWA|navegador|loja|ainda não/i }] },

  // ─── Saudações/agradecimentos/despedidas (10) ───
  { id: "greet-01", category: "greeting", input: "oi", expected: [{ type: "chat" }] },
  { id: "greet-02", category: "greeting", input: "olá lu", expected: [{ type: "chat" }] },
  { id: "greet-03", category: "greeting", input: "bom dia lu", expected: [{ type: "check_in" }, { type: "chat" }], note: "Check-in + resumo motivador" },
  { id: "greet-04", category: "greeting", input: "boa noite lu", expected: [{ type: "check_out" }, { type: "chat" }] },
  { id: "greet-05", category: "greeting", input: "obrigado!", expected: [{ type: "chat" }] },
  { id: "greet-06", category: "greeting", input: "valeu", expected: [{ type: "chat" }] },
  { id: "greet-07", category: "greeting", input: "tchau", expected: [{ type: "chat" }] },
  { id: "greet-08", category: "greeting", input: "deixa pra lá", expected: [{ type: "chat" }] },
  { id: "greet-09", category: "greeting", input: "blz", expected: [{ type: "chat" }] },
  { id: "greet-10", category: "greeting", input: "haha", expected: [{ type: "chat" }] },
];
