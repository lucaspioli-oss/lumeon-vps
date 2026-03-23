"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    const isChunkError =
      error?.message?.includes("ChunkLoadError") ||
      error?.message?.includes("Loading chunk") ||
      error?.message?.includes("Failed to fetch dynamically imported module") ||
      error?.name === "ChunkLoadError";

    if (isChunkError) {
      const reloaded = sessionStorage.getItem("chunk-reload-attempted");
      if (!reloaded) {
        sessionStorage.setItem("chunk-reload-attempted", "1");
        window.location.reload();
      }
    }
  }, [error]);

  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, background: "#0B0F1A" }}>
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
            fontFamily: "Inter, system-ui, sans-serif",
          }}
        >
          <div style={{ textAlign: "center", maxWidth: 360 }}>
            <div style={{ fontSize: 52, marginBottom: 16 }}>⚠️</div>
            <h1 style={{ color: "#EDEDED", fontSize: 20, fontWeight: 700, marginBottom: 8 }}>
              Algo deu errado
            </h1>
            <p style={{ color: "#8A8F98", fontSize: 14, marginBottom: 24, lineHeight: 1.6 }}>
              Ocorreu um erro inesperado. Recarregue a página ou entre em contato com o suporte.
            </p>
            <button
              onClick={() => {
                sessionStorage.removeItem("chunk-reload-attempted");
                window.location.reload();
              }}
              style={{
                width: "100%",
                padding: "10px 0",
                borderRadius: 12,
                background: "#8B5CF6",
                color: "#fff",
                fontSize: 14,
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                marginBottom: 12,
              }}
            >
              Recarregar página
            </button>
            <button
              onClick={() => {
                sessionStorage.removeItem("chunk-reload-attempted");
                reset();
              }}
              style={{
                width: "100%",
                padding: "10px 0",
                borderRadius: 12,
                background: "#1E293B",
                color: "#EDEDED",
                fontSize: 14,
                fontWeight: 600,
                border: "none",
                cursor: "pointer",
                marginBottom: 12,
              }}
            >
              Tentar novamente
            </button>
            <a
              href="https://wa.me/5511940887781?text=Ol%C3%A1!%20Estou%20com%20um%20problema%20no%20Lumeon%20%F0%9F%99%8F"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "block",
                width: "100%",
                padding: "10px 0",
                borderRadius: 12,
                border: "1px solid #475569",
                background: "transparent",
                color: "#8A8F98",
                fontSize: 14,
                fontWeight: 600,
                textDecoration: "none",
                textAlign: "center",
                cursor: "pointer",
              }}
            >
              Falar com o suporte
            </a>
            {error?.digest && (
              <p style={{ color: "#334155", fontSize: 10, marginTop: 16 }}>
                código: {error.digest}
              </p>
            )}
          </div>
        </div>
      </body>
    </html>
  );
}
