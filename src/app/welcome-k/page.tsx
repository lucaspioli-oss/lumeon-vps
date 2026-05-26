import { LandingClientK } from "./landing-client-k";

export const metadata = {
  title: "Lumeon — Hábitos, agenda, finanças. Sua assistente no WhatsApp que não te deixa sumir.",
  description:
    "Sua rotina inteira em um só lugar, com uma assistente no WhatsApp que insiste com você. 7 dias grátis.",
  openGraph: {
    title: "Lumeon — Hábitos, agenda, finanças. Sua assistente no WhatsApp que não te deixa sumir.",
    description:
      "Sua rotina inteira em um só lugar, com uma assistente no WhatsApp que insiste com você. Teste grátis por 7 dias.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeKPage() {
  return <LandingClientK />;
}
