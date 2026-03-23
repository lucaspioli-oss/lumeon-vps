"use client";

import { useEffect, useState } from "react";

export function DynamicBackground() {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    // Detectar preferência do usuário
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return (
    <>
      <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
        {/* Gradientes animados (blobs) */}
        <div
          className="absolute top-0 right-0 w-[600px] h-[600px] rounded-full blur-3xl opacity-[0.04] dark:opacity-[0.06]"
          style={{
            background: "radial-gradient(circle, rgb(var(--neon-blue)) 0%, transparent 70%)",
            animation: reducedMotion ? "none" : "blob1 20s ease-in-out infinite",
          }}
        />
        <div
          className="absolute bottom-0 left-0 w-[500px] h-[500px] rounded-full blur-3xl opacity-[0.04] dark:opacity-[0.06]"
          style={{
            background: "radial-gradient(circle, rgb(var(--primary-500)) 0%, transparent 70%)",
            animation: reducedMotion ? "none" : "blob2 25s ease-in-out infinite",
          }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] h-[700px] rounded-full blur-3xl opacity-[0.03] dark:opacity-[0.04]"
          style={{
            background: "radial-gradient(circle, rgb(var(--neon-magenta)) 0%, transparent 70%)",
            animation: reducedMotion ? "none" : "blob3 30s ease-in-out infinite",
          }}
        />

        {/* Vignette overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(circle at center, transparent 0%, rgba(0,0,0,0.1) 100%)",
          }}
        />

        {/* Noise texture (CSS only) */}
        <div
          className="absolute inset-0 opacity-[0.015] dark:opacity-[0.025]"
          style={{
            backgroundImage: `url("data:image/svg+xml,%3Csvg viewBox='0 0 400 400' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' /%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' /%3E%3C/svg%3E")`,
          }}
        />
      </div>

      <style jsx global>{`
        @keyframes blob1 {
          0%,
          100% {
            transform: translate(0, 0) scale(1);
          }
          33% {
            transform: translate(50px, -50px) scale(1.1);
          }
          66% {
            transform: translate(-30px, 30px) scale(0.9);
          }
        }

        @keyframes blob2 {
          0%,
          100% {
            transform: translate(0, 0) scale(1);
          }
          33% {
            transform: translate(-60px, 40px) scale(1.15);
          }
          66% {
            transform: translate(40px, -40px) scale(0.85);
          }
        }

        @keyframes blob3 {
          0%,
          100% {
            transform: translate(-50%, -50%) scale(1);
          }
          33% {
            transform: translate(calc(-50% + 30px), calc(-50% - 30px)) scale(1.05);
          }
          66% {
            transform: translate(calc(-50% - 40px), calc(-50% + 40px)) scale(0.95);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          * {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
          }
        }
      `}</style>
    </>
  );
}
