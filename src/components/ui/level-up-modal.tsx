"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Trophy, Sparkles, Shield, X } from "lucide-react";
import { Button } from "./button";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";

const COLORS = ["#8B5CF6", "#00E5FF", "#f59e0b", "#fbbf24", "#FF2E9F"];
const PARTICLE_COUNT = 60;

interface LevelUpModalProps {
  isOpen: boolean;
  level: number;
  title: string;
  onClose: () => void;
}

export function LevelUpModal({ isOpen, level, title, onClose }: LevelUpModalProps) {
  const t = useTranslations("ui");
  const [show, setShow] = useState(false);
  const { playRewardSound } = useRewardSound();
  const confettiRef = useRef<HTMLDivElement>(null);

  const spawnConfetti = useCallback(() => {
    const container = confettiRef.current;
    if (!container) return;

    // Clear previous
    container.innerHTML = "";

    const shapes = ["square", "rect", "circle"] as const;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const el = document.createElement("div");
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      const size = 4 + Math.random() * 8;
      const color = COLORS[i % COLORS.length];
      const angle = Math.random() * Math.PI * 2;
      const velocity = 0.25 + Math.random() * 0.55; // fraction of viewport
      const tx = Math.cos(angle) * velocity * vw;
      const ty = Math.sin(angle) * velocity * vh;
      const rot = Math.random() * 720 - 360;
      const duration = 1200 + Math.random() * 1200;
      const delay = Math.random() * 250;

      el.style.position = "absolute";
      el.style.left = "50%";
      el.style.top = "40%";
      el.style.width = shape === "rect" ? `${size * 1.5}px` : `${size}px`;
      el.style.height = `${size}px`;
      el.style.borderRadius = shape === "circle" ? "50%" : shape === "rect" ? "2px" : "1px";
      el.style.backgroundColor = color;
      el.style.willChange = "transform, opacity";

      container.appendChild(el);

      // Web Animations API — works on all modern browsers, no CSS variable issues
      el.animate(
        [
          {
            transform: "translate(-50%, -50%) scale(0) rotate(0deg)",
            opacity: 1,
          },
          {
            transform: `translate(calc(-50% + ${tx * 0.6}px), calc(-50% + ${ty * 0.4}px)) scale(1.2) rotate(${rot * 0.3}deg)`,
            opacity: 1,
            offset: 0.15,
          },
          {
            transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty * 0.7}px)) scale(1) rotate(${rot * 0.7}deg)`,
            opacity: 0.85,
            offset: 0.5,
          },
          {
            transform: `translate(calc(-50% + ${tx * 1.1}px), calc(-50% + ${ty}px + ${vh * 0.3}px)) scale(0.5) rotate(${rot}deg)`,
            opacity: 0,
          },
        ],
        {
          duration,
          delay,
          easing: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
          fill: "forwards",
        }
      );
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setShow(true);
      playRewardSound();
      try { navigator?.vibrate?.([80, 50, 80, 50, 120]); } catch {}
    } else {
      setShow(false);
    }
  }, [isOpen, playRewardSound]);

  // Dispara confetti DEPOIS que show=true renderizou o container no DOM
  useEffect(() => {
    if (show && isOpen && confettiRef.current) {
      requestAnimationFrame(() => {
        spawnConfetti();
      });
    }
  }, [show, isOpen, spawnConfetti]);

  if (!isOpen && !show) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-300 p-4",
        show ? "opacity-100" : "opacity-0"
      )}
      onClick={onClose}
    >
      {/* Confetti container — particles injected via DOM + Web Animations API */}
      <div ref={confettiRef} className="absolute inset-0 overflow-hidden pointer-events-none" />

      {/* Flash overlay */}
      {show && (
        <div className="absolute inset-0 bg-primary-500/20 animate-levelup-flash pointer-events-none" />
      )}

      {/* Modal Content */}
      <div
        className={cn(
          "relative bg-gradient-to-br from-[#0F172A] via-primary-900/20 to-[#0F172A] border-2 border-primary-500/50",
          "rounded-2xl p-6 max-w-md w-full shadow-2xl shadow-primary-500/20 max-h-[85vh] overflow-y-auto",
          "animate-in zoom-in-95 duration-300"
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <X className="w-5 h-5 text-zinc-400" />
        </button>

        {/* Trophy Icon */}
        <div className="flex justify-center mb-6">
          <div className="relative">
            <div className="absolute inset-0 bg-primary-500/30 rounded-full blur-2xl animate-pulse" />
            <div className="relative bg-gradient-to-br from-neon-blue to-primary-500 rounded-full p-6 trophy-bounce">
              <Trophy className="w-16 h-16 text-white" />
            </div>
          </div>
        </div>

        {/* Title */}
        <h2 className="text-3xl font-bold text-center text-white mb-2">
          {t("levelUp.title")}
        </h2>

        {/* Level Badge */}
        <div className="flex items-center justify-center gap-2 mb-4">
          <Shield className="w-6 h-6 text-primary-400" />
          <span className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-neon-blue via-primary-400 to-neon-pink">
            {level}
          </span>
        </div>

        {/* New Title */}
        <div className="text-center mb-6">
          <p className="text-zinc-400 text-sm mb-1">{t("levelUp.newTitleUnlocked")}</p>
          <p className="text-xl lg:text-2xl font-bold text-primary-300 break-words px-2">{title}</p>
        </div>

        {/* Sparkles */}
        <div className="flex justify-center gap-2 mb-6">
          <Sparkles className="w-5 h-5 text-neon-blue animate-pulse" />
          <Sparkles className="w-5 h-5 text-primary-400 animate-pulse delay-75" />
          <Sparkles className="w-5 h-5 text-neon-pink animate-pulse delay-150" />
        </div>

        {/* Message */}
        <p className="text-center text-zinc-300 mb-6 leading-relaxed break-words px-2">
          {t("levelUp.message")}
        </p>

        {/* Button */}
        <Button
          onClick={onClose}
          className="w-full bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold py-3 glow-sm"
        >
          {t("levelUp.continueJourney")}
        </Button>
      </div>
    </div>
  );
}
