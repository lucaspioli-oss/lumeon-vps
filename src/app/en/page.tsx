import { headers } from "next/headers";
import { detectCountry } from "@/lib/geo";
import { resolveLpPricing, nativePricing, currencyForCountry } from "@/lib/lp-pricing";
import { LandingClientEn } from "./landing-client-en";

export const metadata = {
  title: "Lumeon — Habits, calendar, finances, study & focus. Your WhatsApp assistant that won't let you disappear.",
  description:
    "Your entire routine in one place, with a native iPhone app, Focus Mode and a WhatsApp assistant that keeps you on track. 7 days free.",
  openGraph: {
    title: "Lumeon — Habits, calendar, finances, study & focus.",
    description:
      "Your entire routine in one place, with a native iPhone app, Focus Mode and a WhatsApp assistant. Try it free for 7 days.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default async function WelcomeEnPage() {
  const country = await detectCountry(await headers());
  // Visitante no Brasil (mercado doméstico da conta Stripe): o Adaptive Pricing
  // não converte USD→BRL pro doméstico, então mostramos e cobramos o preço BRL
  // nativo (alinhado ao que o checkout cobra). Demais países: base USD + Adaptive
  // Pricing converte no checkout. Falha/timeout → pricing null → literais USD.
  const pricing =
    currencyForCountry(country) === "BRL"
      ? nativePricing(
          country,
          "BRL",
          {
            monthlyPerMonth: 29.9,
            quarterlyPerMonth: 24.9,
            quarterlyTotal: 74.9,
            annualPerMonth: 19.9,
            annualTotal: 238.8,
          },
          "en",
        )
      : await resolveLpPricing(
          country,
          "USD",
          {
            monthlyPerMonth: 5.99,
            quarterlyPerMonth: 4.99,
            quarterlyTotal: 14.99,
            annualPerMonth: 3.99,
            annualTotal: 47.99,
          },
          "en",
        );
  return <LandingClientEn pricing={pricing} />;
}
