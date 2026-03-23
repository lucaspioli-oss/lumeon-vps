"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#8B5CF6", "#00E5FF", "#FFD700", "#FF2E9F", "#FF4FD8", "#a78bfa", "#10B981"];

export function ConfettiExplosion() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const count = 40;

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      const size = 4 + Math.random() * 6;
      const isRect = Math.random() > 0.5;
      const color = COLORS[Math.floor(Math.random() * COLORS.length)];
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
      const distance = 60 + Math.random() * 180;
      const tx = Math.cos(angle) * distance;
      const ty = Math.sin(angle) * distance - 30;
      const rot = Math.random() * 720 - 360;

      el.style.cssText = `
        position: absolute;
        left: 50%;
        top: 0;
        width: ${size}px;
        height: ${isRect ? size * 1.6 : size}px;
        background: ${color};
        border-radius: ${isRect ? "1px" : "50%"};
        pointer-events: none;
      `;

      container.appendChild(el);

      el.animate(
        [
          { transform: "translate(-50%, 0) rotate(0deg) scale(1)", opacity: 1 },
          { opacity: 1, offset: 0.7 },
          { transform: `translate(calc(-50% + ${tx}px), ${ty}px) rotate(${rot}deg) scale(0.2)`, opacity: 0 },
        ],
        {
          duration: 900 + Math.random() * 400,
          delay: Math.random() * 120,
          easing: "cubic-bezier(0.22, 0.61, 0.36, 1)",
          fill: "forwards",
        }
      );
    }

    const timeout = setTimeout(() => {
      if (container) container.innerHTML = "";
    }, 2000);

    return () => clearTimeout(timeout);
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed left-0 right-0 top-16 pointer-events-none z-[100]"
      style={{ height: 0 }}
    />
  );
}
