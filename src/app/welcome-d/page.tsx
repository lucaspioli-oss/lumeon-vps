import { LandingClientD } from "./landing-client-d";

export const metadata = {
  title: "Lumeon — O sistema que organiza sua vida inteira",
  description:
    "Hábitos, finanças, nutrição, tarefas, treinos e agenda num único painel. Com WhatsApp, IA e gamificação para você realmente continuar usando.",
  openGraph: {
    title: "Lumeon — O sistema que organiza sua vida inteira",
    description:
      "Hábitos, finanças, nutrição, tarefas, treinos e agenda num único painel.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeDPage() {
  return <LandingClientD />;
}
