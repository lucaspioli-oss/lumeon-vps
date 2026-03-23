import { LandingClientH } from "./landing-client-h";

export const metadata = {
  title: "Lumeon — Organize sua vida inteira num lugar só. Em 2 minutos.",
  description:
    "Hábitos, finanças, nutrição, tarefas e treinos num único sistema. A Lu te cobra no WhatsApp, protege seus streaks, e não te deixa esquecer. 7 dias grátis.",
  openGraph: {
    title: "Lumeon — Organize sua vida inteira num lugar só. Em 2 minutos.",
    description:
      "Pare de alternar entre 7 apps. O Lumeon junta tudo, te cobra no WhatsApp quando você some, e transforma consistência em jogo. Teste grátis por 7 dias.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeHPage() {
  return <LandingClientH />;
}
