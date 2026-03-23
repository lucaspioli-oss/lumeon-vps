import { LandingClientC } from "./landing-client-c";

export const metadata = {
  title: "Lumeon — O sistema que organiza sua vida inteira",
  description:
    "Hábitos, finanças, nutrição, tarefas, treinos e agenda num único sistema integrado. Com IA, WhatsApp e gamificação para você continuar usando de verdade.",
  openGraph: {
    title: "Lumeon — O sistema que organiza sua vida inteira",
    description:
      "Hábitos, finanças, nutrição, tarefas, treinos e agenda num único sistema. IA + gamificação + WhatsApp.",
    url: "https://lumeonapp.com",
    siteName: "Lumeon",
    locale: "pt_BR",
    type: "website",
  },
};

export default function WelcomeCPage() {
  return <LandingClientC />;
}
