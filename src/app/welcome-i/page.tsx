import { LandingClientI } from "./landing-client-i";

export const metadata = {
  title: "Lumeon — Pare de desistir da sua rotina. Agora ela se mantém sozinha.",
  description:
    "Hábitos, finanças, nutrição, tarefas e treinos num único sistema gamificado. A Lu te cobra no WhatsApp quando você some. 7 dias grátis.",
  openGraph: {
    title: "Lumeon — Pare de desistir da sua rotina. Agora ela se mantém sozinha.",
    description:
      "1 sistema com 12 módulos integrados, assistente no WhatsApp e gamificação que transforma consistência em jogo. Teste grátis por 7 dias.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeIPage() {
  return <LandingClientI />;
}
