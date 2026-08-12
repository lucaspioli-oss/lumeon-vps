/**
 * Transporte WhatsApp — fachada da Cloud API oficial (Meta).
 *
 * Este módulo NÃO tem implementação própria: ele reexporta `whatsapp-cloud.ts`,
 * que fala com a Graph API. O objetivo é que os ~16 consumidores existentes
 * (`@/lib/whatsapp`) passem pela rota oficial sem que nenhum deles precise
 * mudar de import.
 *
 * Histórico: até 07/ago/2026 este arquivo era a implementação Baileys (cliente
 * não-oficial), responsável pelos bans do número em 5/jul e 24/jul. O webhook
 * de entrada já havia migrado para a Cloud API em 31/jul, mas a saída continuou
 * apontando para o socket Baileys — que nunca sobe. Resultado: o bot recebia a
 * mensagem, formulava a resposta e falhava no envio com "WhatsApp not
 * connected". Esta fachada fecha essa metade.
 *
 * O código Baileys foi PRESERVADO, inativo, em `legacy/whatsapp-baileys/` (fora
 * de `src/` e no `exclude` do tsconfig — não compila, não entra no bundle, não
 * roda). Para consultá-lo ou restaurá-lo, o arquivo está intacto lá.
 *
 * Uma única export do módulo antigo não existe aqui: `assertSessionForJid`, que
 * era gestão de sessão de criptografia do Baileys. Nenhum arquivo do projeto a
 * importava — a Cloud API não tem esse conceito.
 *
 * Referência: docs/whatsapp-cloud-api.md
 */

export * from "@/lib/whatsapp-cloud";
