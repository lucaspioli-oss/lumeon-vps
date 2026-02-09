"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function NotFound() {
  const router = useRouter();

  useEffect(() => {
    // Redireciona automaticamente para o dashboard após 1 segundo
    const timer = setTimeout(() => {
      router.push("/");
    }, 1000);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-950 via-zinc-900 to-zinc-950">
      <div className="text-center px-6">
        <div className="mb-8">
          <div className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-primary-600 mb-4">
            404
          </div>
          <h1 className="text-3xl font-bold text-zinc-100 mb-3">
            Página não encontrada
          </h1>
          <p className="text-zinc-400 mb-6">
            A página que você está procurando não existe.
          </p>
        </div>

        <div className="flex items-center justify-center gap-2 text-sm text-zinc-500">
          <div className="animate-spin rounded-full h-4 w-4 border-2 border-primary-500 border-t-transparent" />
          <span>Redirecionando para o dashboard...</span>
        </div>

        <div className="mt-8">
          <button
            onClick={() => router.push("/")}
            className="text-primary-500 hover:text-primary-400 transition-colors underline"
          >
            Ir agora para o dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
