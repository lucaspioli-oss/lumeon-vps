// i18n do Hub de Mensagens (chat estilo ChatGPT/Gemini do app).
//
// O system prompt base (getSystemPrompt) já é 100% focado no Lumeon e está em pt-BR.
// O esquema de actions/campos é language-agnostic — o que muda por locale é o IDIOMA
// das mensagens visíveis ao usuário (campo `response` do chat e as confirmações). Em
// vez de manter 3 cópias do prompt gigante, anexamos uma DIRETIVA DE IDIOMA forte que
// instrui o modelo a escrever todo texto voltado ao usuário no idioma do locale,
// preservando a estrutura JSON. Confirmações determinísticas de ações são traduzidas
// aqui (com fallback para pt nas ações de cauda longa).

import { generateTextResponse } from "@/lib/user-context";

export type MessagesLocale = "pt" | "en" | "es";

const VALID_LOCALES: MessagesLocale[] = ["pt", "en", "es"];

/** Normaliza qualquer entrada de locale (ex.: "pt-BR", "en-US") para pt/en/es. */
export function normalizeLocale(input: unknown): MessagesLocale {
  const raw = String(input ?? "").toLowerCase().slice(0, 2);
  return (VALID_LOCALES as string[]).includes(raw) ? (raw as MessagesLocale) : "pt";
}

/** Código de idioma para o Whisper (ISO-639-1). */
export function whisperLanguage(locale: MessagesLocale): string {
  return locale; // pt/en/es já são códigos válidos do Whisper
}

const LANG_NAME: Record<MessagesLocale, string> = {
  pt: "português do Brasil (pt-BR)",
  en: "English",
  es: "español",
};

/**
 * Diretiva de idioma anexada ao final do system prompt. Mantém a extração de actions
 * idêntica, mas força TODA string visível ao usuário (campo "response" das ações chat,
 * mensagens de erro/pergunta) no idioma do locale. NÃO traduz nomes de tipos/campos.
 */
export function localeDirective(locale: MessagesLocale): string {
  if (locale === "pt") {
    return `\n\nIDIOMA DE RESPOSTA: o usuário está escrevendo em ${LANG_NAME.pt}. Responda TODO texto voltado ao usuário (campos "response", perguntas, confirmações) em ${LANG_NAME.pt}.`;
  }
  return `\n\nRESPONSE LANGUAGE (CRITICAL): The user is writing in ${LANG_NAME[locale]}. Write ALL user-facing text — every "response" field of chat actions, every question you ask, every confirmation — in ${LANG_NAME[locale]}. Keep the JSON structure, action "type" values and field names exactly as specified (in English). Translate ONLY the natural-language content shown to the user. Interpret the user's request in ${LANG_NAME[locale]} with the same rules described above.`;
}

// ─── Confirmações localizadas (displayText de ações executadas) ─────────────────
// Cobrem as ações mais comuns em en/es. Ações de cauda longa caem no gerador pt
// (generateTextResponse) — documentado como fallback aceitável.

const MEAL_LABELS: Record<MessagesLocale, Record<string, string>> = {
  pt: { breakfast: "Café da manhã", lunch: "Almoço", dinner: "Jantar", snack: "Lanche" },
  en: { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" },
  es: { breakfast: "Desayuno", lunch: "Almuerzo", dinner: "Cena", snack: "Merienda" },
};

function num(action: Record<string, unknown>, key: string): number {
  return Number(action[key]) || 0;
}

function localizeEn(action: Record<string, unknown>): string | null {
  switch (action.type) {
    case "chat":
      return (action.response as string) || "Sorry, I couldn't generate a response.";
    case "unknown":
      return "I didn't quite get that. Could you rephrase?";
    case "habit":
      return `Habit "${action.name}" created! 🎯`;
    case "task": {
      const parts = [`Task "${action.title}" created`];
      if (action.date) parts.push(`for ${action.date}`);
      if (action.time) parts.push(`at ${action.time}`);
      return parts.join(" ") + "! 📝";
    }
    case "meal": {
      const meal = MEAL_LABELS.en[action.mealType as string] || "Meal";
      return `${meal} logged: ${action.description}! 🍽️`;
    }
    case "expense":
      return `Expense of ${num(action, "amount")} logged${action.note ? ` — ${action.note}` : ""}! 💰`;
    case "income":
      return `Income of ${num(action, "amount")} logged${action.note ? ` — ${action.note}` : ""}! 💰`;
    case "reminder": {
      const parts = [`Reminder "${action.title}" created`];
      if (action.dueDate) parts.push(`for ${action.dueDate}`);
      return parts.join(", ") + "! 🔔";
    }
    case "event": {
      const parts = [`Event "${action.title}" created`];
      if (action.startDate) parts.push(`on ${action.startDate}`);
      if (action.startTime) parts.push(`at ${action.startTime}`);
      return parts.join(" ") + "! 📅";
    }
    case "water": {
      const ml = num(action, "milliliters");
      return `${ml}ml of water logged! 💧`;
    }
    case "check_in":
      return "Check-in done! Good morning, let's get productive! ☀️✅";
    case "check_out":
      return "Check-out done! Good night! 🌙✅";
    case "toggle_habit":
      return `Habit "${action.habitName}" marked as done! ✅`;
    case "complete_task":
      return `Task "${action.taskTitle}" completed! ✅`;
    case "list_today":
      return "Pulling up your day...";
    case "navigate":
      return `Opening ${action.page}! 🚀`;
    default:
      return null;
  }
}

function localizeEs(action: Record<string, unknown>): string | null {
  switch (action.type) {
    case "chat":
      return (action.response as string) || "Lo siento, no pude generar una respuesta.";
    case "unknown":
      return "No te entendí bien. ¿Puedes reformularlo?";
    case "habit":
      return `¡Hábito "${action.name}" creado! 🎯`;
    case "task": {
      const parts = [`Tarea "${action.title}" creada`];
      if (action.date) parts.push(`para ${action.date}`);
      if (action.time) parts.push(`a las ${action.time}`);
      return parts.join(" ") + "! 📝";
    }
    case "meal": {
      const meal = MEAL_LABELS.es[action.mealType as string] || "Comida";
      return `${meal} registrado: ${action.description}! 🍽️`;
    }
    case "expense":
      return `Gasto de ${num(action, "amount")} registrado${action.note ? ` — ${action.note}` : ""}! 💰`;
    case "income":
      return `Ingreso de ${num(action, "amount")} registrado${action.note ? ` — ${action.note}` : ""}! 💰`;
    case "reminder": {
      const parts = [`Recordatorio "${action.title}" creado`];
      if (action.dueDate) parts.push(`para ${action.dueDate}`);
      return parts.join(", ") + "! 🔔";
    }
    case "event": {
      const parts = [`Evento "${action.title}" creado`];
      if (action.startDate) parts.push(`el ${action.startDate}`);
      if (action.startTime) parts.push(`a las ${action.startTime}`);
      return parts.join(" ") + "! 📅";
    }
    case "water": {
      const ml = num(action, "milliliters");
      return `¡${ml}ml de agua registrados! 💧`;
    }
    case "check_in":
      return "¡Check-in hecho! ¡Buenos días, a producir! ☀️✅";
    case "check_out":
      return "¡Check-out hecho! ¡Buenas noches! 🌙✅";
    case "toggle_habit":
      return `¡Hábito "${action.habitName}" marcado como hecho! ✅`;
    case "complete_task":
      return `¡Tarea "${action.taskTitle}" completada! ✅`;
    case "list_today":
      return "Buscando tu día...";
    case "navigate":
      return `¡Abriendo ${action.page}! 🚀`;
    default:
      return null;
  }
}

/**
 * Texto de confirmação (displayText) de uma ação, localizado. pt delega ao gerador
 * canônico; en/es traduzem as ações comuns e caem no gerador pt nas demais (a maioria
 * do texto visível em outros idiomas vem do campo "response" do chat, já no locale).
 */
export function generateLocalizedTextResponse(action: Record<string, unknown>, locale: MessagesLocale): string {
  if (locale === "en") {
    const en = localizeEn(action);
    if (en !== null) return en;
  } else if (locale === "es") {
    const es = localizeEs(action);
    if (es !== null) return es;
  }
  return generateTextResponse(action);
}
