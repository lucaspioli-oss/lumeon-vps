import type { MetadataRoute } from "next";

/**
 * Web App Manifest — permite "instalar" o Lumeon na tela inicial (principalmente
 * no Android), abrindo em tela cheia como um app. É puramente aditivo:
 * NÃO há service worker (logo, sem cache offline que prenda versão antiga).
 * Para quem usa no navegador normal, não muda nada.
 *
 * O Next.js serve este arquivo em /manifest.webmanifest e injeta a tag
 * <link rel="manifest"> automaticamente.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Lumeon",
    short_name: "Lumeon",
    description: "Sua vida organizada em um só lugar — hábitos, agenda, finanças, refeições e mais.",
    start_url: "/dash",
    scope: "/",
    display: "standalone",
    background_color: "#0B0F1A",
    theme_color: "#0B0F1A",
    orientation: "portrait",
    lang: "pt-BR",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
