import { LandingClientG } from "./landing-client-g";

export const metadata = {
  title: "Lumeon — O sistema que não te deixa sumir.",
  description:
    "Hábitos, finanças, nutrição, tarefas e treinos num só lugar. Com WhatsApp que te cobra, IA que te entende, e gamificação que te mantém.",
  openGraph: {
    title: "Lumeon — O sistema que não te deixa sumir.",
    description:
      "Toda segunda você recomeça. Toda sexta desiste. O Lumeon é o sistema que muda isso — te persegue no WhatsApp, protege seus streaks, e não te deixa esquecer.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeGPage() {
  return <LandingClientG />;
}
