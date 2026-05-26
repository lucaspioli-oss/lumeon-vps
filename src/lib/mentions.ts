/**
 * Menções @username — helpers compartilhados entre server (parsing/notificação)
 * e client (renderização). O formato segue o `usernameSchema`: 3-20 chars,
 * apenas [a-z0-9_].
 */

// Captura @username garantindo que não venha logo após um caractere de palavra
// (evita pegar e-mails como "fulano@user"). O lookbehind exige início de texto
// ou um separador antes do @.
export const MENTION_REGEX = /(^|[^a-zA-Z0-9_])@([a-z0-9_]{3,20})/g;

/**
 * Extrai usernames únicos (lowercase) mencionados no texto.
 */
export function extractMentions(text: string): string[] {
  const found = new Set<string>();
  for (const match of text.matchAll(MENTION_REGEX)) {
    found.add(match[2].toLowerCase());
  }
  return Array.from(found);
}

export type MentionToken =
  | { type: "text"; value: string }
  | { type: "mention"; username: string };

/**
 * Quebra um texto em tokens de texto puro e menções, preservando a ordem.
 * Usado pela renderização para transformar @username em links.
 */
export function tokenizeMentions(text: string): MentionToken[] {
  const tokens: MentionToken[] = [];
  let lastIndex = 0;
  // Regex sem o grupo de prefixo para localizar a posição exata do "@".
  const re = /@([a-z0-9_]{3,20})/g;
  for (const match of text.matchAll(re)) {
    const start = match.index ?? 0;
    // Só trata como menção se o caractere anterior não for de palavra (igual ao
    // MENTION_REGEX) — caso contrário é parte de outra string (ex: e-mail).
    const prevChar = start > 0 ? text[start - 1] : "";
    if (prevChar && /[a-zA-Z0-9_]/.test(prevChar)) continue;

    if (start > lastIndex) {
      tokens.push({ type: "text", value: text.slice(lastIndex, start) });
    }
    tokens.push({ type: "mention", username: match[1].toLowerCase() });
    lastIndex = start + match[0].length;
  }
  if (lastIndex < text.length) {
    tokens.push({ type: "text", value: text.slice(lastIndex) });
  }
  return tokens;
}
