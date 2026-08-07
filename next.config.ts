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
    // sharp é binário nativo — bundlar quebra o .node. Só as capas de disciplina usam,
    // e via import() dinâmico dentro do server.
    "sharp",
  ],
  async rewrites() {
    return [
      // Capas de disciplina: os arquivos moram fora do diretório de deploy, então
      // `public/` não os alcança. A URL pública é /media/... para que o nginx possa
      // assumir o serving depois (location /media/ com alias) sem quebrar link salvo.
      { source: "/media/covers/:path*", destination: "/api/media/covers/:path*" },
    ];
  },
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
        // HTML pages — nunca cachear, sempre buscar versão mais recente.
        // `media/` fora: as capas de disciplina têm hash do conteúdo no nome e são
        // imutáveis, e este no-cache se somava ao Cache-Control da rota (o cliente
        // recebia os dois headers e o immutable virava letra morta).
        source: "/((?!_next/static|_next/image|favicon|media/|.*\\..*).*)",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Pragma", value: "no-cache" },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
