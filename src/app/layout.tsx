import type { Metadata } from "next";
import { BottomNav } from "@/components/layout/bottom-nav";
import { DynamicBackground } from "@/components/ui/dynamic-background";
import { ClientProviders } from "@/components/providers/client-providers";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import "./globals.css";

export const metadata: Metadata = {
  title: "LifeQuest Planner",
  description: "Gamified habit tracking for a better life",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  const showAdmin = isAdmin(session?.user?.email);

  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="antialiased min-h-screen bg-zinc-950" suppressHydrationWarning>
        <DynamicBackground />
        <ClientProviders>
          <div className="pb-20 relative">
            {children}
          </div>
          <BottomNav isAdmin={showAdmin} />
        </ClientProviders>
      </body>
    </html>
  );
}
