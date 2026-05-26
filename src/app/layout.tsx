import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { AppChrome } from "@/components/layout/app-chrome";
import { DynamicBackground } from "@/components/ui/dynamic-background";
import { ClientProviders } from "@/components/providers/client-providers";
import { FacebookPixelWrapper } from "@/components/analytics/facebook-pixel";
import { GoogleAnalytics } from "@/components/analytics/google-analytics";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lumeon",
  description: "Gamifique sua vida, evolua todos os dias",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48" },
      { url: "/favicon.png", type: "image/png" },
    ],
    apple: "/favicon.png",
  },
  other: {
    "apple-mobile-web-app-capable": "yes",
    "apple-mobile-web-app-status-bar-style": "black-translucent",
    "apple-mobile-web-app-title": "Lumeon",
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover" as const,
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0B0F1A" },
    { media: "(prefers-color-scheme: light)", color: "#F9FAFB" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  const showAdmin = isAdmin(session?.user?.email);
  const locale = await getLocale();

  const themeScript = `(function(){try{var p=localStorage.getItem('lumeon-palette')||'violet';var m=localStorage.getItem('lumeon-color-mode')==='light'?'light':'dark';document.documentElement.setAttribute('data-palette',p);document.documentElement.className=m+' ${inter.variable}';}catch(e){document.documentElement.className='dark ${inter.variable}';}})();`;
  const chunkErrorScript = `(function(){var KEY='lumeon-chunk-reload';function reload(reason){try{var last=sessionStorage.getItem(KEY);var now=Date.now();if(!last||(now-parseInt(last))>30000){sessionStorage.setItem(KEY,String(now));console.warn('[lumeon] Recarregando por JS desatualizado:',reason);window.location.reload();}}catch(e){window.location.reload();}}window.addEventListener('error',function(e){var t=e.target;if(t&&t!==window&&(t.tagName==='SCRIPT'||t.tagName==='LINK')){var src=t.src||t.href||'';if(src.indexOf('/_next/')!==-1){reload('resource-404:'+src);return;}}var m=e.message||'';if(m.indexOf('ChunkLoadError')!==-1||m.indexOf('Loading chunk')!==-1||m.indexOf('Failed to find Server Action')!==-1){reload(m);}},true);window.addEventListener('unhandledrejection',function(e){var m=e.reason&&(e.reason.message||String(e.reason));if(m&&(m.indexOf('ChunkLoadError')!==-1||m.indexOf('Loading chunk')!==-1||m.indexOf('Failed to find Server Action')!==-1)){reload(m);}});})();`;

  return (
    <html lang={locale} className={`dark ${inter.variable}`} data-palette="violet" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: chunkErrorScript }} />
      </head>
      <body className="antialiased min-h-screen bg-surface-base font-sans" suppressHydrationWarning>
        <noscript>
          <img
            height="1"
            width="1"
            style={{ display: "none" }}
            src="https://www.facebook.com/tr?id=1898513530799746&ev=PageView&noscript=1"
            alt=""
          />
        </noscript>
        <FacebookPixelWrapper />
        <GoogleAnalytics />
        <DynamicBackground />
        <NextIntlClientProvider>
          <ClientProviders userId={session?.user?.id}>
            <AppChrome isAdmin={showAdmin}>
              {children}
            </AppChrome>
          </ClientProviders>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
