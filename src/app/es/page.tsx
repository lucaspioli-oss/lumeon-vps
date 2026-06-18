import { LandingClientEs } from "./landing-client-es";

export const metadata = {
  title: "Lumeon — Hábitos, agenda, finanzas. Tu asistente en WhatsApp que no te deja desaparecer.",
  description:
    "Toda tu rutina en un solo lugar, con un asistente en WhatsApp que insiste contigo. 7 días gratis.",
  openGraph: {
    title: "Lumeon — Hábitos, agenda, finanzas. Tu asistente en WhatsApp que no te deja desaparecer.",
    description:
      "Toda tu rutina en un solo lugar, con un asistente en WhatsApp que insiste contigo. Pruébalo gratis por 7 días.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeEsPage() {
  return <LandingClientEs />;
}
