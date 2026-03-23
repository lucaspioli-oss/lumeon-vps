"use client";

import { useEffect } from "react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Chunk load failure = build atualizado com browser com cache antigo
    // Recarrega automaticamente uma vez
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
    <div className="min-h-screen bg-[#0B0F1A] flex items-center justify-center p-4">
      <div className="text-center max-w-sm">
        <div className="text-5xl mb-4">⚠️</div>
        <h1 className="text-xl font-bold text-white mb-2">Algo deu errado</h1>
        <p className="text-sm text-[#8A8F98] mb-6 leading-relaxed">
          Ocorreu um erro inesperado. Tente recarregar a página ou entre em contato com o suporte.
        </p>
        <div className="flex flex-col gap-3">
          <button
            onClick={() => {
              sessionStorage.removeItem("chunk-reload-attempted");
              reset();
            }}
            className="w-full py-2.5 rounded-xl bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium transition-colors"
          >
            Tentar novamente
          </button>
          <button
            onClick={() => {
              sessionStorage.removeItem("chunk-reload-attempted");
              window.location.reload();
            }}
            className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-medium transition-colors"
          >
            Recarregar página
          </button>
          <a
            href="https://wa.me/5511940887781?text=Ol%C3%A1!%20Estou%20com%20um%20problema%20no%20Lumeon%20%F0%9F%99%8F"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-xl border border-slate-600 hover:border-slate-500 text-[#8A8F98] hover:text-white text-sm font-medium transition-colors text-center"
          >
            Falar com o suporte
          </a>
        </div>
        {error?.digest && (
          <p className="text-[10px] text-slate-600 mt-4">código: {error.digest}</p>
        )}
      </div>
    </div>
  );
}
