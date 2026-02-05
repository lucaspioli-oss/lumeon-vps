import type { Metadata } from "next";
import { BottomNav } from "@/components/layout";
import { DynamicBackground } from "@/components/ui";
import "./globals.css";

export const metadata: Metadata = {
  title: "LifeQuest Planner",
  description: "Gamified habit tracking for a better life",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="antialiased min-h-screen bg-zinc-50 dark:bg-zinc-950">
        <DynamicBackground />
        <div className="pb-20 relative">
          {children}
        </div>
        <BottomNav />
      </body>
    </html>
  );
}
