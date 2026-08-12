// Normalização de texto para leitura natural por TTS, com suporte a locale.
//
// O Hub de Mensagens reaproveita a lógica da voz, mas precisa funcionar em pt/en/es.
// A parte UNIVERSAL (remoção de emojis e markdown) vale para qualquer idioma. A parte
// pt-BR (números por extenso, "reais", meses em português) só faz sentido em pt — em
// en/es ela produziria palavras erradas, então aplicamos apenas a normalização leve e
// deixamos o TTS-1 (multilíngue) ler números/datas no idioma certo sozinho.
//
// NOTA: a rota de voz (/api/voice/process) mantém a própria cópia pt-BR intacta — este
// módulo é exclusivo do Hub de Mensagens (não refatoramos a voz de propósito).

export type MessagesLocale = "pt" | "en" | "es";

const EMOJI_RE =
  /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{27BF}\u{2702}-\u{27B0}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}✅❌⬜🔑☀️🌙⭐🎯📝🍽️💰🔔📅💧📋✏️🗑️⚡]/gu;

/** Strip universal: emojis + markdown + pontuação que o TTS lê literalmente. */
function stripUniversal(text: string): string {
  let result = text;

  // Remove emojis (causam artefatos na leitura)
  result = result.replace(EMOJI_RE, "");

  // Remove formatação markdown
  result = result.replace(/\*\*(.+?)\*\*/g, "$1"); // **bold**
  result = result.replace(/\*(.+?)\*/g, "$1"); // *italic*
  result = result.replace(/_(.+?)_/g, "$1"); // _italic_
  result = result.replace(/`(.+?)`/g, "$1"); // `code`

  // Pontuação especial que o TTS lê literalmente → pausa
  result = result.replace(/[—–]/g, ", "); // em/en-dash
  result = result.replace(/\.\.\./g, ", "); // reticências
  result = result.replace(/!{2,}/g, "!");
  result = result.replace(/\?{2,}/g, "?");

  return result;
}

// pt-BR: números/horas/datas/moeda por extenso (mesma lógica da voz).
function normalizePt(text: string): string {
  let result = stripUniversal(text);

  const numberWords: Record<number, string> = {
    0: "zero", 1: "uma", 2: "duas", 3: "três", 4: "quatro", 5: "cinco",
    6: "seis", 7: "sete", 8: "oito", 9: "nove", 10: "dez",
    11: "onze", 12: "doze", 13: "treze", 14: "quatorze", 15: "quinze",
    16: "dezesseis", 17: "dezessete", 18: "dezoito", 19: "dezenove",
    20: "vinte", 21: "vinte e uma", 22: "vinte e duas", 23: "vinte e três",
  };
  const minuteWords: Record<number, string> = {
    0: "", 1: "um", 2: "dois", 3: "três", 4: "quatro", 5: "cinco",
    6: "seis", 7: "sete", 8: "oito", 9: "nove", 10: "dez",
    11: "onze", 12: "doze", 13: "treze", 14: "quatorze", 15: "quinze",
    16: "dezesseis", 17: "dezessete", 18: "dezoito", 19: "dezenove",
    20: "vinte", 25: "vinte e cinco", 30: "trinta", 35: "trinta e cinco",
    40: "quarenta", 45: "quarenta e cinco", 50: "cinquenta", 55: "cinquenta e cinco",
  };
  result = result.replace(/(\d{1,2}):(\d{2})/g, (_, h, m) => {
    const hour = parseInt(h, 10);
    const min = parseInt(m, 10);
    const hourWord = numberWords[hour] || h;
    if (min === 0) return hour === 1 ? `${hourWord} hora` : `${hourWord} horas`;
    const minWord = minuteWords[min] ?? String(min);
    return `${hourWord} e ${minWord}`;
  });

  const months = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
  result = result.replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => {
    const day = parseInt(d, 10);
    const monthName = months[parseInt(m, 10) - 1] || m;
    const currentYear = new Date().getFullYear();
    const yearNum = parseInt(y, 10);
    const dayWord = day === 1 ? "primeiro" : String(day);
    if (yearNum === currentYear) return `${dayWord} de ${monthName}`;
    return `${dayWord} de ${monthName} de ${y}`;
  });

  result = result.replace(/R\$\s?(\d+)[.,]00/g, "$1 reais");
  result = result.replace(/R\$\s?(\d+)[.,](\d{2})/g, "$1 reais e $2 centavos");
  result = result.replace(/R\$\s?(\d+)/g, "$1 reais");

  result = result.replace(/(\d+)\/(\d+)/g, "$1 de $2");
  result = result.replace(/\((\w+)\)/g, "$1");

  result = result.replace(/\s{2,}/g, " ").trim();
  return result;
}

// en/es: normalização leve. Mantém ISO date "2026-03-01" → "2026 03 01" iria atrapalhar,
// então convertemos travessões de data em barras só pra evitar leitura de "menos".
function normalizeLight(text: string): string {
  let result = stripUniversal(text);
  // ISO date → "01/03/2026" evita que o TTS leia o hífen como "minus".
  result = result.replace(/(\d{4})-(\d{2})-(\d{2})/g, (_, y, m, d) => `${d}/${m}/${y}`);
  result = result.replace(/\s{2,}/g, " ").trim();
  return result;
}

/** Normaliza texto para TTS de acordo com o locale. */
export function normalizeTTSText(text: string, locale: MessagesLocale = "pt"): string {
  return locale === "pt" ? normalizePt(text) : normalizeLight(text);
}

/** Velocidade de leitura do TTS por locale (nova é multilíngue; 1.0 funciona bem). */
export function ttsSpeedForLocale(_locale: MessagesLocale): number {
  return 1.0;
}
