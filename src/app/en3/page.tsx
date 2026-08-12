import { headers } from "next/headers";
import { detectCountry } from "@/lib/geo";
import { resolveLpPricing } from "@/lib/lp-pricing";
import { LandingClientEn3 } from "./landing-client-en3";

export const metadata = {
  title: "Lumeon — Habits, calendar, finances. Your WhatsApp assistant that won't let you disappear.",
  description:
    "Your entire routine in one place, with a WhatsApp assistant that keeps you on track. 7 days free.",
  openGraph: {
    title: "Lumeon — Habits, calendar, finances. Your WhatsApp assistant that won't let you disappear.",
    description:
      "Your entire routine in one place, with a WhatsApp assistant that keeps you on track. Try it free for 7 days.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default async function WelcomeEn3Page() {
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
    "en",
  );
  return <LandingClientEn3 pricing={pricing} />;
}
