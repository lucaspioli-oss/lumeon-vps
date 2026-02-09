"use client";

import { useEffect, useState } from "react";

interface Confetti {
  id: number;
  x: number;
  y: number;
  rotation: number;
  color: string;
  size: number;
  delay: number;
}

export function ConfettiExplosion() {
  const [confetti, setConfetti] = useState<Confetti[]>([]);

  useEffect(() => {
    // Gera 30 confetes com posições e cores aleatórias
    const newConfetti: Confetti[] = Array.from({ length: 30 }, (_, i) => ({
      id: i,
      x: Math.random() * 200 - 100, // -100 a 100
      y: Math.random() * -150 - 50, // -50 a -200 (para cima)
      rotation: Math.random() * 360,
      color: [
        '#E02B2B', // primary red
        '#FF2E2E', // accent red
        '#FFD700', // gold
        '#00D4FF', // cyan
        '#FF6B9D', // pink
        '#9333EA', // purple
      ][Math.floor(Math.random() * 6)],
      size: Math.random() * 8 + 4, // 4 a 12px
      delay: Math.random() * 100, // 0 a 100ms
    }));

    setConfetti(newConfetti);

    // Remove confetes após animação
    const timeout = setTimeout(() => {
      setConfetti([]);
    }, 2000);

    return () => clearTimeout(timeout);
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden">
      {confetti.map((c) => (
        <div
          key={c.id}
          className="absolute top-1/2 left-1/2 animate-confetti"
          style={{
            '--x': `${c.x}px`,
            '--y': `${c.y}px`,
            animationDelay: `${c.delay}ms`,
          } as React.CSSProperties}
        >
          <div
            className="rounded-full"
            style={{
              width: `${c.size}px`,
              height: `${c.size}px`,
              backgroundColor: c.color,
              transform: `rotate(${c.rotation}deg)`,
            }}
          />
        </div>
      ))}
    </div>
  );
}
