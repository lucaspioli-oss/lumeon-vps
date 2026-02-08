"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Trophy, Sparkles, Shield, X } from "lucide-react";
import { Button } from "./button";
import { useRewardSound } from "@/lib/hooks/use-reward-sound";

interface LevelUpModalProps {
  isOpen: boolean;
  level: number;
  title: string;
  onClose: () => void;
}

export function LevelUpModal({ isOpen, level, title, onClose }: LevelUpModalProps) {
  const [show, setShow] = useState(false);
  const [confetti, setConfetti] = useState<Array<{ id: number; left: number; delay: number; duration: number }>>([]);
  const { playRewardSound } = useRewardSound();

  useEffect(() => {
    if (isOpen) {
      setShow(true);
      playRewardSound();
      // Generate confetti particles
      const particles = Array.from({ length: 50 }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        delay: Math.random() * 0.5,
        duration: 2 + Math.random() * 2,
      }));
      setConfetti(particles);
    } else {
      setShow(false);
      setConfetti([]);
    }
  }, [isOpen, playRewardSound]);

  if (!isOpen && !show) return null;

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm transition-opacity duration-300",
        show ? "opacity-100" : "opacity-0"
      )}
      onClick={onClose}
    >
      {/* Confetti Animation */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {confetti.map((particle) => (
          <div
            key={particle.id}
            className="absolute w-2 h-2 animate-confetti"
            style={{
              left: `${particle.left}%`,
              top: "-10%",
              animationDelay: `${particle.delay}s`,
              animationDuration: `${particle.duration}s`,
              backgroundColor: [
                "#dc2626", // crimson
                "#f87171", // red light
                "#f59e0b", // amber
                "#fbbf24", // yellow
                "#991b1b", // deep red
              ][particle.id % 5],
            }}
          />
        ))}
      </div>

      {/* Modal Content */}
      <div
        className={cn(
          "relative bg-gradient-to-br from-zinc-900 via-primary-900/20 to-zinc-900 border-2 border-primary-500/50",
          "rounded-2xl p-8 max-w-md w-full mx-4 shadow-2xl shadow-primary-500/20",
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
            <div className="relative bg-gradient-to-br from-amber-400 to-primary-500 rounded-full p-6">
              <Trophy className="w-16 h-16 text-white" />
            </div>
          </div>
        </div>

        {/* Title */}
        <h2 className="text-3xl font-bold text-center text-white mb-2">
          Level Up!
        </h2>

        {/* Level Badge */}
        <div className="flex items-center justify-center gap-2 mb-4">
          <Shield className="w-6 h-6 text-primary-400" />
          <span className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-primary-400 to-rose-300">
            {level}
          </span>
        </div>

        {/* New Title */}
        <div className="text-center mb-6">
          <p className="text-zinc-400 text-sm mb-1">Novo título desbloqueado:</p>
          <p className="text-xl sm:text-2xl font-bold text-primary-300 break-words px-2">{title}</p>
        </div>

        {/* Sparkles */}
        <div className="flex justify-center gap-2 mb-6">
          <Sparkles className="w-5 h-5 text-amber-400 animate-pulse" />
          <Sparkles className="w-5 h-5 text-primary-400 animate-pulse delay-75" />
          <Sparkles className="w-5 h-5 text-rose-300 animate-pulse delay-150" />
        </div>

        {/* Message */}
        <p className="text-center text-zinc-300 mb-6 leading-relaxed break-words px-2">
          Você está evoluindo! Continue sua jornada rumo à grandeza. 🚀
        </p>

        {/* Button */}
        <Button
          onClick={onClose}
          className="w-full bg-gradient-to-r from-primary-600 to-primary-500 hover:from-primary-500 hover:to-primary-400 text-white font-semibold py-3 glow-sm"
        >
          Continuar Jornada
        </Button>
      </div>

      <style jsx>{`
        @keyframes confetti {
          0% {
            transform: translateY(0) rotate(0deg);
            opacity: 1;
          }
          100% {
            transform: translateY(100vh) rotate(720deg);
            opacity: 0;
          }
        }
        .animate-confetti {
          animation: confetti linear infinite;
        }
      `}</style>
    </div>
  );
}
