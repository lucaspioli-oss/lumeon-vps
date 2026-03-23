import { LandingClient12 } from "./landing-client";

export const metadata = {
  title: "Lumeon — Gamifique sua Vida",
  description:
    "Plataforma completa de produtividade pessoal com gamificação. Hábitos, finanças, alimentação, tarefas e muito mais.",
  robots: { index: false, follow: false }, // não indexar variante de teste
};

export default function LpBPage() {
  return <LandingClient12 />;
}
