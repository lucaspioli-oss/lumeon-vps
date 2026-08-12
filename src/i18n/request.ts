import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";
import fs from "fs";
import path from "path";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "./config";

/**
 * Carrega TODOS os namespaces de /messages/{locale}/*.json e mescla num
 * único objeto, onde a chave de cada namespace é o nome do arquivo.
 * Ex.: messages/en/finance.json  ->  messages.finance.*
 *
 * Essa estrutura (um arquivo por área) permite traduzir várias áreas em
 * paralelo sem conflito de escrita no mesmo arquivo.
 */
const cache = new Map<Locale, Record<string, unknown>>();

function loadMessages(locale: Locale): Record<string, unknown> {
  const isProd = process.env.NODE_ENV === "production";
  if (isProd && cache.has(locale)) return cache.get(locale)!;

  const dir = path.join(process.cwd(), "messages", locale);
  const messages: Record<string, unknown> = {};

  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith(".json")) continue;
    const namespace = file.replace(/\.json$/, "");
    const raw = fs.readFileSync(path.join(dir, file), "utf8");
    messages[namespace] = JSON.parse(raw);
  }

  if (isProd) cache.set(locale, messages);
  return messages;
}

/**
 * Carrega as mensagens de um locale com fallback no idioma padrão.
 * Exportado para reuso fora do getRequestConfig (ex.: páginas que precisam
 * forçar um locale específico via NextIntlClientProvider aninhado).
 */
export function getMessagesForLocale(locale: Locale): Record<string, unknown> {
  let messages = loadMessages(locale);

  // Fallback de robustez: completa namespaces ausentes com o idioma padrão,
  // garantindo que nenhuma tela quebre se uma tradução faltar.
  if (locale !== defaultLocale) {
    const fallback = loadMessages(defaultLocale);
    messages = { ...fallback, ...messages };
  }

  return messages;
}

export default getRequestConfig(async () => {
  const store = await cookies();
  const cookieLocale = store.get(LOCALE_COOKIE)?.value;
  const locale: Locale = isLocale(cookieLocale) ? cookieLocale : defaultLocale;

  return { locale, messages: getMessagesForLocale(locale) };
});
