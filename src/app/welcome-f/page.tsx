import { LandingClientF } from "./landing-client-f";

export const metadata = {
  title: "Lumeon — Você não tem problema de disciplina. Tem problema de sistema.",
  description:
    "12 apps numa assinatura só. Hábitos, finanças, nutrição, tarefas e treinos integrados com WhatsApp, IA e gamificação.",
  openGraph: {
    title: "Lumeon — Você não tem problema de disciplina. Tem problema de sistema.",
    description:
      "Toda segunda você recomeça. Toda sexta você desiste. O problema nunca foi você. O Lumeon é o sistema que muda isso.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeFPage() {
  return <LandingClientF />;
}
