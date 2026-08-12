import { cookies } from "next/headers";
import { NextIntlClientProvider } from "next-intl";
import { stripe } from "@/lib/stripe";
import { isLocale, LOCALE_COOKIE, defaultLocale, type Locale } from "@/i18n/config";
import { getMessagesForLocale } from "@/i18n/request";
import BemVindoClient from "./bem-vindo-client";

/**
 * /bem-vindo — destino pós-checkout (success_url do Stripe) e também o wizard
 * de onboarding. O idioma normalmente vem do cookie `lumeon-locale` gravado
 * pelas LPs /en e /es. Mas se o usuário cair aqui SEM o cookie (outro device,
 * aba anônima, cookies limpos), o onboarding renderizaria em pt-BR mesmo tendo
 * pago via LP internacional.
 *
 * Blindagem: quando não há cookie de idioma válido e existe um session_id na
 * URL, recuperamos o idioma da metadata da sessão Stripe (gravada no checkout)
 * e forçamos esse locale via NextIntlClientProvider aninhado — garantindo o
 * onboarding no idioma certo independentemente do cookie.
 */
export default async function BemVindoPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const cookieStore = await cookies();
  const cookieLocale = cookieStore.get(LOCALE_COOKIE)?.value;
  const hasExplicitLocale = isLocale(cookieLocale);

  let locale: Locale = hasExplicitLocale ? (cookieLocale as Locale) : defaultLocale;

  // Só consulta o Stripe quando o cookie não definiu um idioma — evita uma
  // chamada extra no caminho comum (usuário com cookie já setado pela LP).
  if (!hasExplicitLocale && sessionId) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const sessionLocale = session.metadata?.locale;
      if (isLocale(sessionLocale)) locale = sessionLocale;
    } catch (err) {
      console.error("[bem-vindo] Falha ao resolver locale da sessão Stripe:", err);
    }
  }

  const messages = getMessagesForLocale(locale);

  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      <BemVindoClient initialLocale={locale} />
    </NextIntlClientProvider>
  );
}
