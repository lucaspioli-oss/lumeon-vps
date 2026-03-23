import { LandingClientJ } from "./landing-client-j";

export const metadata = {
  title: "Lumeon — Hábitos, agenda, finanças. Controle em segundos por áudio no WhatsApp.",
  description:
    "Sua rotina inteira em um só lugar, com uma assistente no WhatsApp que não te deixa sumir. 7 dias grátis.",
  openGraph: {
    title: "Lumeon — Hábitos, agenda, finanças. Controle em segundos por áudio no WhatsApp.",
    description:
      "Sua rotina inteira em um só lugar, com uma assistente no WhatsApp que não te deixa sumir. Teste grátis por 7 dias.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeJPage() {
  return <LandingClientJ />;
}
