"use server";

import { cookies } from "next/headers";
import { defaultLocale, isLocale, LOCALE_COOKIE } from "./config";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * Persiste a preferência de idioma do usuário no cookie.
 * O próximo render (server) já lê o novo locale via i18n/request.ts.
 *
 * Se houver sessão, também grava em User.locale para que a preferência
 * sobreviva a logout/troca de device (o middleware repõe o cookie a partir
 * desse campo via JWT).
 */
export async function setLocale(locale: string) {
  const value = isLocale(locale) ? locale : defaultLocale;
  const store = await cookies();
  store.set(LOCALE_COOKIE, value, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 ano
    sameSite: "lax",
  });

  // Persiste durável no usuário logado (best-effort — não bloqueia o cookie).
  try {
    const session = await auth();
    const userId = (session?.user as Record<string, unknown> | undefined)?.id as string | undefined;
    if (userId) {
      await prisma.user.update({ where: { id: userId }, data: { locale: value } });
    }
  } catch (err) {
    console.error("[i18n] Failed to persist locale to User:", err instanceof Error ? err.message : err);
  }
}
