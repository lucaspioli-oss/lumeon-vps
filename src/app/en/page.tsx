import { LandingClientEn } from "./landing-client-en";

export const metadata = {
  title: "Lumeon — Habits, calendar, finances. Your WhatsApp assistant that won't let you disappear.",
  description:
    "Your entire routine in one place, with a WhatsApp assistant that keeps you on track. 7 days free.",
  openGraph: {
    title: "Lumeon — Habits, calendar, finances. Your WhatsApp assistant that won't let you disappear.",
    description:
      "Your entire routine in one place, with a WhatsApp assistant that keeps you on track. Try it free for 7 days.",
    siteName: "Lumeon",
    type: "website",
  },
};

export default function WelcomeEnPage() {
  return <LandingClientEn />;
}
