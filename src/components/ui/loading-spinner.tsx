"use client";

export function LoadingSpinner() {
  return (
    <div className="flex flex-col items-center justify-center gap-4">
      {/* Ícone animado - Estrela pulsante com rotação */}
      <div className="relative">
        <div className="absolute inset-0 animate-ping">
          <div className="w-16 h-16 rounded-full bg-primary-500/30" />
        </div>
        <div className="relative animate-spin-slow">
          <svg
            className="w-16 h-16 text-primary-500"
            fill="currentColor"
            viewBox="0 0 24 24"
          >
            <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
          </svg>
        </div>
      </div>

      {/* Texto opcional */}
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '0ms' }} />
        <div className="w-2 h-2 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '150ms' }} />
        <div className="w-2 h-2 rounded-full bg-primary-500 animate-bounce" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}
