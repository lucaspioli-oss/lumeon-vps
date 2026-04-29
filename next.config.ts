import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: true,
  },
  serverExternalPackages: [
    "@whiskeysockets/baileys",
    "qrcode",
    "xlsx",
  ],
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

export default nextConfig;
