"use server";

import { cookies } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "./config";

/**
 * Persiste a preferência de idioma do usuário no cookie.
 * O próximo render (server) já lê o novo locale via i18n/request.ts.
 *
 * Etapa 2: também gravar em Settings.locale para sincronizar entre dispositivos.
 */
export async function setLocale(locale: string) {
  const value = isLocale(locale) ? locale : defaultLocale;
  const store = await cookies();
  store.set(LOCALE_COOKIE, value, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 ano
    sameSite: "lax",
  });
}
