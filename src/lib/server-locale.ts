import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { defaultLocale, isLocale, LOCALE_COOKIE, type Locale } from "@/i18n/config";

/**
 * Resolve o locale do usuário no servidor (rotas de API / Server Components).
 *
 * Precedência:
 *   1. session.user.locale  (durável; vem do JWT, ver src/lib/auth.ts)
 *   2. cookie lumeon-locale  (preferência anônima / pré-login)
 *   3. defaultLocale (pt-BR)
 *
 * Para jobs/cron sem request (ex.: notification-engine), NÃO use isto —
 * leia `user.locale` direto do banco e normalize com `normalizeLocale`.
 */
export async function getServerLocale(): Promise<Locale> {
  try {
    const session = await auth();
    const fromUser = (session?.user as Record<string, unknown> | undefined)?.locale;
    if (isLocale(fromUser)) return fromUser;
  } catch {
    // sem sessão / fora de contexto autenticado → cai no cookie
  }

  try {
    const store = await cookies();
    const fromCookie = store.get(LOCALE_COOKIE)?.value;
    if (isLocale(fromCookie)) return fromCookie;
  } catch {
    // sem request context (ex.: chamada fora de rota) → default
  }

  return defaultLocale;
}

/** Normaliza um valor cru (ex.: `user.locale` do banco) para um Locale válido. */
export function normalizeLocale(value: unknown): Locale {
  return isLocale(value) ? value : defaultLocale;
}

/**
 * Nome do campo de tradução no modelo Food para um dado locale.
 * pt-BR → namePt | en → nameEn | es → nameEs
 */
export function nameFieldFor(locale: Locale): "namePt" | "nameEn" | "nameEs" {
  if (locale === "en") return "nameEn";
  if (locale === "es") return "nameEs";
  return "namePt";
}
