"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function NotFound() {
  const router = useRouter();

  useEffect(() => {
    // Redireciona automaticamente para o dashboard após 1 segundo
    const timer = setTimeout(() => {
      router.push("/dash");
    }, 1000);

    return () => clearTimeout(timer);
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-surface-base via-surface-card to-surface-base">
      <div className="text-center px-6">
        <div className="mb-8">
          <div className="text-8xl font-black text-transparent bg-clip-text bg-gradient-to-r from-neon-blue to-primary-500 mb-4">
            404
          </div>
          <h1 className="text-3xl font-bold text-zinc-800 dark:text-zinc-100 mb-3">
            Página não encontrada
          </h1>
          <p className="text-zinc-400 mb-6">
            A página que você está procurando não existe.
          </p>
        </div>

        <div className="flex items-center justify-center gap-3 text-sm text-zinc-500">
          <div className="dot-spinner" style={{ width: 24, height: 24 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="dot-spinner__dot" style={{ width: 4, height: 4, margin: -2, animationDelay: `${i * 0.15}s`, transform: `rotate(${i * 45}deg) translateY(-9px)` }} />
            ))}
          </div>
          <span>Redirecionando para o dashboard...</span>
        </div>

        <div className="mt-8">
          <button
            onClick={() => router.push("/dash")}
            className="text-primary-500 hover:text-primary-400 transition-colors underline"
          >
            Ir agora para o dashboard
          </button>
        </div>
      </div>
    </div>
  );
}
