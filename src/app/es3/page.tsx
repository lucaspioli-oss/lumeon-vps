import { headers } from "next/headers";
import { detectCountry } from "@/lib/geo";
import { resolveLpPricing } from "@/lib/lp-pricing";
import { LandingClientEs3 } from "./landing-client-es3";

export const metadata = {
  title: "Lumeon — Hábitos, agenda, finanzas. Tu asistente en WhatsApp que no te deja desaparecer.",
  description:
    "Toda tu rutina en un solo lugar, con un asistente en WhatsApp que insiste contigo. 7 días gratis.",
  openGraph: {
    title: "Lumeon — Hábitos, agenda, finanzas. Tu asistente en WhatsApp que no te deja desaparecer.",
    description:
      "Toda tu rutina en un solo lugar, con un asistente en WhatsApp que insiste contigo. Pruébalo gratis por 7 días.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default async function WelcomeEs3Page() {
  // Detecta o país do visitante e resolve o preço na moeda local, sobre a
  // base USD. Falha/timeout/moeda-base → pricing null → LP usa os literais USD.
  const country = await detectCountry(await headers());
  const pricing = await resolveLpPricing(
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
  return <LandingClientEs3 pricing={pricing} />;
}
