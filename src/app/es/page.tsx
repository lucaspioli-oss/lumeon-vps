import { headers } from "next/headers";
import { detectCountry } from "@/lib/geo";
import { resolveLpPricing, nativePricing, currencyForCountry } from "@/lib/lp-pricing";
import { LandingClientEs } from "./landing-client-es";

export const metadata = {
  title: "Lumeon — Hábitos, agenda, finanzas, estudios y enfoque. Tu asistente en WhatsApp que no te deja desaparecer.",
  description:
    "Toda tu rutina en un solo lugar, con una app nativa para iPhone, Modo Enfoque y un asistente en WhatsApp que insiste contigo. 7 días gratis.",
  openGraph: {
    title: "Lumeon — Hábitos, agenda, finanzas, estudios y enfoque.",
    description:
      "Toda tu rutina en un solo lugar, con una app nativa para iPhone, Modo Enfoque y un asistente en WhatsApp. Pruébalo gratis por 7 días.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default async function WelcomeEsPage() {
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
          "es",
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
          "es",
        );
  return <LandingClientEs pricing={pricing} />;
}
