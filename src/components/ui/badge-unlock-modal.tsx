"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Sparkles, X } from "lucide-react";
import { Button } from "./button";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";
import { BADGE_RARITY_CONFIG, BADGE_CATEGORY_CONFIG } from "@/lib/constants";
import type { BadgeDefinition, BadgeRarity } from "@/types";

const RARITY_COLORS: Record<BadgeRarity, string[]> = {
  comum:    ["#71717a", "#a1a1aa", "#8B5CF6", "#00E5FF", "#d4d4d8"],
  raro:     ["#3B82F6", "#60A5FA", "#8B5CF6", "#00E5FF", "#93C5FD"],
  epico:    ["#8B5CF6", "#A78BFA", "#C084FC", "#FF2E9F", "#00E5FF"],
  lendario: ["#FFD700", "#FDE047", "#F59E0B", "#8B5CF6", "#FF2E9F"],
};

const RARITY_GRADIENT: Record<BadgeRarity, string> = {
  comum:    "from-zinc-500 to-zinc-400",
  raro:     "from-blue-500 to-blue-400",
  epico:    "from-purple-500 to-purple-400",
  lendario: "from-yellow-500 to-amber-400",
};

const PARTICLE_COUNT: Record<BadgeRarity, number> = {
  comum: 20,
  raro: 35,
  epico: 50,
  lendario: 60,
};

interface BadgeUnlockModalProps {
  isOpen: boolean;
  badge: BadgeDefinition | null;
  onClose: () => void;
}

export function BadgeUnlockModal({ isOpen, badge, onClose }: BadgeUnlockModalProps) {
  const t = useTranslations("ui");
  const tg = useTranslations("gamification");
  const [show, setShow] = useState(false);
  const { playRewardSound } = useRewardSound();
  const confettiRef = useRef<HTMLDivElement>(null);

  const spawnConfetti = useCallback((rarity: BadgeRarity) => {
    const container = confettiRef.current;
    if (!container) return;
    container.innerHTML = "";

    const colors = RARITY_COLORS[rarity];
    const count = PARTICLE_COUNT[rarity];
    const shapes = ["square", "rect", "circle"] as const;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    for (let i = 0; i < count; i++) {
      const el = document.createElement("div");
      const shape = shapes[Math.floor(Math.random() * shapes.length)];
      const size = 4 + Math.random() * 8;
      const color = colors[i % colors.length];
      const angle = Math.random() * Math.PI * 2;
      const velocity = 0.25 + Math.random() * 0.55;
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
    if (isOpen && badge) {
      setShow(true);
      playRewardSound();
    } else {
      setShow(false);
    }
  }, [isOpen, badge, playRewardSound]);

  // Dispara confetti DEPOIS que show=true renderizou o container no DOM
  useEffect(() => {
    if (show && badge && confettiRef.current) {
      requestAnimationFrame(() => {
        spawnConfetti(badge.rarity);
      });
    }
  }, [show, badge, spawnConfetti]);

  if (!isOpen || !badge || !show) return null;

  const rarityConfig = BADGE_RARITY_CONFIG[badge.rarity];
  const categoryConfig = BADGE_CATEGORY_CONFIG[badge.category];
  const badgeName = tg.has(`badges.${badge.id}.name`) ? tg(`badges.${badge.id}.name`) : badge.name;
  const badgeDesc = tg.has(`badges.${badge.id}.description`) ? tg(`badges.${badge.id}.description`) : badge.description;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-300 p-4",
        show ? "opacity-100" : "opacity-0"
      )}
      onClick={onClose}
    >
      {/* Confetti */}
      <div ref={confettiRef} className="absolute inset-0 overflow-hidden pointer-events-none" />

      {/* Flash overlay */}
      <div className={cn("absolute inset-0 pointer-events-none animate-levelup-flash", {
        "bg-zinc-400/10": badge.rarity === "comum",
        "bg-blue-400/15": badge.rarity === "raro",
        "bg-purple-500/20": badge.rarity === "epico",
        "bg-yellow-400/20": badge.rarity === "lendario",
      })} />

      {/* Modal */}
      <div
        className={cn(
          "relative bg-gradient-to-br from-surface-card via-surface-elevated to-surface-card",
          "border-2 rounded-2xl p-6 max-w-sm w-full shadow-2xl max-h-[85vh] overflow-y-auto",
          "animate-in zoom-in-95 duration-300",
          {
            "border-zinc-400": badge.rarity === "comum",
            "border-blue-400 shadow-lg shadow-blue-500/30": badge.rarity === "raro",
            "border-purple-400 shadow-lg shadow-purple-500/30": badge.rarity === "epico",
            "border-yellow-400 shadow-lg shadow-yellow-500/30": badge.rarity === "lendario",
          }
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <X className="w-5 h-5 text-zinc-400" />
        </button>

        {/* Badge Icon */}
        <div className="flex justify-center mb-5">
          <div className="relative">
            <div className={cn(
              "absolute inset-0 rounded-full blur-2xl animate-pulse",
              {
                "bg-zinc-500/20": badge.rarity === "comum",
                "bg-blue-500/30": badge.rarity === "raro",
                "bg-purple-500/30": badge.rarity === "epico",
                "bg-yellow-500/30": badge.rarity === "lendario",
              }
            )} />
            <div className={cn(
              "relative bg-gradient-to-br rounded-full p-5 badge-bounce",
              RARITY_GRADIENT[badge.rarity]
            )}>
              <span className="text-5xl block">{badge.icon}</span>
            </div>
          </div>
        </div>

        {/* Title */}
        <h2 className="text-2xl font-bold text-center text-white mb-1">
          {t("badgeUnlock.title")}
        </h2>

        {/* Badge name */}
        <p className={cn(
          "text-xl font-bold text-center mb-2",
          {
            "text-zinc-300": badge.rarity === "comum",
            "text-blue-300": badge.rarity === "raro",
            "text-purple-300": badge.rarity === "epico",
            "text-yellow-300": badge.rarity === "lendario",
          }
        )}>
          {badgeName}
        </p>

        {/* Description */}
        <p className="text-center text-zinc-400 text-sm mb-4">
          {badgeDesc}
        </p>

        {/* Category & Rarity */}
        <div className="flex items-center justify-center gap-2 mb-5">
          <span className="px-2.5 py-1 rounded-full bg-surface-skeleton text-xs text-zinc-400">
            {categoryConfig.icon} {categoryConfig.label}
          </span>
          <span className={cn(
            "px-2.5 py-1 rounded-full text-xs font-medium border",
            {
              "border-zinc-400 text-zinc-300 bg-zinc-500/10": badge.rarity === "comum",
              "border-blue-400 text-blue-300 bg-blue-500/10": badge.rarity === "raro",
              "border-purple-400 text-purple-300 bg-purple-500/10": badge.rarity === "epico",
              "border-yellow-400 text-yellow-300 bg-yellow-500/10": badge.rarity === "lendario",
            }
          )}>
            {rarityConfig.label}
          </span>
        </div>

        {/* Sparkles */}
        <div className="flex justify-center gap-2 mb-5">
          <Sparkles className="w-4 h-4 text-neon-blue animate-pulse" />
          <Sparkles className="w-4 h-4 text-primary-400 animate-pulse delay-75" />
          <Sparkles className="w-4 h-4 text-neon-pink animate-pulse delay-150" />
        </div>

        {/* Button */}
        <Button
          onClick={onClose}
          className={cn(
            "w-full text-white font-semibold py-3 glow-sm bg-gradient-to-r",
            {
              "from-zinc-600 to-zinc-500 hover:from-zinc-500 hover:to-zinc-400": badge.rarity === "comum",
              "from-blue-600 to-blue-500 hover:from-blue-500 hover:to-blue-400": badge.rarity === "raro",
              "from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400": badge.rarity === "epico",
              "from-yellow-600 to-amber-500 hover:from-yellow-500 hover:to-amber-400": badge.rarity === "lendario",
            }
          )}
        >
          {t("badgeUnlock.continue")}
        </Button>
      </div>
    </div>
  );
}
