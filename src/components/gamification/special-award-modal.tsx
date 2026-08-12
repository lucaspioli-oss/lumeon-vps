"use client";

import { useEffect, useRef, useCallback } from "react";
import { Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";

export interface SpecialAward {
  name: string;
  description?: string | null;
  iconEmoji?: string | null;
  color: string;
  glowColor: string;
  animationType?: string;
  rarity?: "SPECIAL" | "RARE" | "EPIC" | "LEGENDARY";
}

interface SpecialAwardModalProps {
  isOpen: boolean;
  award: SpecialAward | null;
  onClose: () => void;
}

/**
 * Popup de premiação: exibido na entrada do app quando o usuário recebe um
 * título especial global ainda não reconhecido. NÃO fecha ao clicar fora
 * (só no X / botão) — conforme padrão de modais com botão de fechar.
 */
export function SpecialAwardModal({ isOpen, award, onClose }: SpecialAwardModalProps) {
  const { playRewardSound } = useRewardSound();
  const confettiRef = useRef<HTMLDivElement>(null);

  const spawnConfetti = useCallback((color: string, glow: string) => {
    const container = confettiRef.current;
    if (!container) return;
    container.innerHTML = "";

    const colors = [color, glow, "#FFFFFF", "#FF2E9F", "#00E5FF", "#FDE047"];
    const count = 70;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      const size = 4 + Math.random() * 9;
      const c = colors[i % colors.length];
      const angle = Math.random() * Math.PI * 2;
      const velocity = 0.25 + Math.random() * 0.6;
      const tx = Math.cos(angle) * velocity * vw;
      const ty = Math.sin(angle) * velocity * vh;
      const rot = Math.random() * 720 - 360;
      const duration = 1300 + Math.random() * 1300;
      const delay = Math.random() * 250;

      el.style.position = "absolute";
      el.style.left = "50%";
      el.style.top = "38%";
      el.style.width = i % 3 === 0 ? `${size * 1.5}px` : `${size}px`;
      el.style.height = `${size}px`;
      el.style.borderRadius = i % 3 === 1 ? "50%" : "1px";
      el.style.backgroundColor = c;
      el.style.willChange = "transform, opacity";

      container.appendChild(el);

      el.animate(
        [
          { transform: "translate(-50%, -50%) scale(0) rotate(0deg)", opacity: 1 },
          { transform: `translate(calc(-50% + ${tx * 0.6}px), calc(-50% + ${ty * 0.4}px)) scale(1.2) rotate(${rot * 0.3}deg)`, opacity: 1, offset: 0.15 },
          { transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty * 0.7}px)) scale(1) rotate(${rot * 0.7}deg)`, opacity: 0.85, offset: 0.5 },
          { transform: `translate(calc(-50% + ${tx * 1.1}px), calc(-50% + ${ty}px + ${vh * 0.3}px)) scale(0.5) rotate(${rot}deg)`, opacity: 0 },
        ],
        { duration, delay, easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)", fill: "forwards" }
      );
    }
  }, []);

  useEffect(() => {
    if (isOpen && award) {
      playRewardSound();
    }
  }, [isOpen, award, playRewardSound]);

  useEffect(() => {
    if (isOpen && award && confettiRef.current) {
      requestAnimationFrame(() => spawnConfetti(award.color, award.glowColor));
    }
  }, [isOpen, award, spawnConfetti]);

  if (!isOpen || !award) return null;

  const color = award.color || "#FBBF24";
  const glow = award.glowColor || color;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-300"
      role="dialog"
      aria-modal="true"
    >
      {/* Confetti (não intercepta cliques) */}
      <div ref={confettiRef} className="absolute inset-0 overflow-hidden pointer-events-none" />

      {/* Card — NÃO fecha ao clicar fora (só X / botão) */}
      <div
        className="relative rank-legend-card bg-gradient-to-br from-surface-card via-surface-elevated to-surface-card rounded-2xl p-7 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-300"
        style={{ boxShadow: `0 0 40px ${glow}55, 0 20px 60px rgba(0,0,0,0.5)` }}
      >
        {/* Close */}
        <button
          onClick={onClose}
          aria-label="Fechar"
          className="absolute top-3 right-3 p-2 rounded-lg hover:bg-white/10 transition-colors z-10"
        >
          <X className="w-5 h-5 text-zinc-400" />
        </button>

        {/* Eyebrow */}
        <p
          className="text-center text-[11px] font-extrabold uppercase tracking-[0.16em] mb-4"
          style={{ color }}
        >
          Reconhecimento especial
        </p>

        {/* Ícone com moldura girando */}
        <div className="flex justify-center mb-5">
          <div className="rank-legend-frame">
            <div
              className="w-24 h-24 rounded-full flex items-center justify-center"
              style={{ background: `radial-gradient(circle at 50% 35%, ${color}33, ${color}0d)` }}
            >
              <span className="text-5xl block">{award.iconEmoji || "💎"}</span>
            </div>
          </div>
        </div>

        {/* Headline */}
        <h2 className="text-lg font-bold text-center text-white/90 mb-1">
          Você recebeu um título especial!
        </h2>

        {/* Nome do título (dourado holográfico) */}
        <p className="rank-legend-name text-3xl font-extrabold text-center mb-2">
          {award.iconEmoji ? `${award.iconEmoji} ` : ""}{award.name}
        </p>

        {/* Descrição */}
        {award.description && (
          <p className="text-center text-zinc-400 text-sm mb-4 px-2">
            {award.description}
          </p>
        )}

        {/* Onde aparece */}
        <div
          className="rounded-xl border px-4 py-3 mb-5 text-center"
          style={{ borderColor: `${color}40`, backgroundColor: `${color}0f` }}
        >
          <p className="text-xs text-zinc-300 leading-relaxed">
            Seu nome agora brilha no <b className="text-white">ranking</b> e no seu{" "}
            <b className="text-white">perfil</b> com esse título exclusivo. Obrigado por
            ser destaque na Lumeon. 🏆
          </p>
        </div>

        {/* Sparkles */}
        <div className="flex justify-center gap-2 mb-5">
          <Sparkles className="w-4 h-4 animate-pulse" style={{ color: glow }} />
          <Sparkles className="w-4 h-4 animate-pulse delay-75" style={{ color }} />
          <Sparkles className="w-4 h-4 animate-pulse delay-150" style={{ color: glow }} />
        </div>

        {/* Botão */}
        <Button
          onClick={onClose}
          className={cn(
            "w-full text-black font-bold py-3 border-0",
            "hover:opacity-90 transition-opacity"
          )}
          style={{ background: `linear-gradient(90deg, ${color}, ${glow})` }}
        >
          Incrível! 🎉
        </Button>
      </div>
    </div>
  );
}
