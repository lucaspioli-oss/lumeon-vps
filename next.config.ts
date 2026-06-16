import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  serverExternalPackages: [
    "@whiskeysockets/baileys",
    "qrcode",
    "xlsx",
    // Extração de texto Moodle (B2) — server-only, pesadas; não bundlar (evita
    // tropeço do webpack com worker do pdf.js etc.). Carregadas via import() dinâmico.
    "pdf-parse",
    "mammoth",
    "officeparser",
  ],
  async redirects() {
    return [
      { source: "/communities", destination: "/comunidade/explorar", permanent: true },
      { source: "/communities/propor", destination: "/comunidade/propor", permanent: true },
      { source: "/communities/:slug", destination: "/comunidade/:slug", permanent: true },
      { source: "/communities/:slug/ranking", destination: "/comunidade/:slug/ranking", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        // HTML pages — nunca cachear, sempre buscar versão mais recente
        source: "/((?!_next/static|_next/image|favicon|.*\\..*).*)",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
