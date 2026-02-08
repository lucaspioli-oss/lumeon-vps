"use client";

import { useMemo } from "react";

interface UserAvatarProps {
  name: string;
  imageUrl?: string;
  level: number;
  xpProgress: number; // 0-100
  size?: "sm" | "md" | "lg" | "xl";
  showRing?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "w-8 h-8 text-xs",
  md: "w-10 h-10 text-sm",
  lg: "w-16 h-16 text-lg",
  xl: "w-24 h-24 text-2xl",
};

const ringSize = {
  sm: 40,
  md: 48,
  lg: 72,
  xl: 104,
};

export function UserAvatar({
  name,
  imageUrl,
  level,
  xpProgress,
  size = "md",
  showRing = true,
  className = "",
}: UserAvatarProps) {
  // Gera iniciais do nome
  const initials = useMemo(() => {
    const words = name.trim().split(" ");
    if (words.length >= 2) {
      return `${words[0][0]}${words[1][0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }, [name]);

  // Calcula ring de progresso
  const circumference = 2 * Math.PI * 20; // raio = 20
  const strokeDashoffset = circumference - (xpProgress / 100) * circumference;

  // Gradient para o ring baseado no nível
  const ringColor = useMemo(() => {
    if (level < 5) return "from-green-400 to-green-600";
    if (level < 10) return "from-blue-400 to-blue-600";
    if (level < 20) return "from-purple-400 to-purple-600";
    return "from-yellow-400 to-yellow-600";
  }, [level]);

  return (
    <div className={`relative inline-block ${className}`}>
      {/* Progress Ring */}
      {showRing && (
        <svg
          className="absolute -inset-1 -rotate-90"
          width={ringSize[size]}
          height={ringSize[size]}
        >
          {/* Background ring */}
          <circle
            cx={ringSize[size] / 2}
            cy={ringSize[size] / 2}
            r="20"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="text-zinc-800"
          />
          {/* Progress ring */}
          <circle
            cx={ringSize[size] / 2}
            cy={ringSize[size] / 2}
            r="20"
            fill="none"
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            className={`bg-gradient-to-r ${ringColor}`}
            style={{
              stroke: "url(#gradient)",
              transition: "stroke-dashoffset 0.5s ease",
            }}
          />
          {/* Gradient definition */}
          <defs>
            <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" className="text-primary-400" stopColor="currentColor" />
              <stop offset="100%" className="text-primary-600" stopColor="currentColor" />
            </linearGradient>
          </defs>
        </svg>
      )}

      {/* Avatar */}
      <div
        className={`${sizeClasses[size]} rounded-full overflow-hidden flex items-center justify-center font-bold bg-gradient-to-br from-primary-500 to-primary-600 text-white shadow-lg relative z-10`}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={name} className="w-full h-full object-cover" />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {/* Level badge */}
      {level > 0 && (
        <div className="absolute -bottom-1 -right-1 z-20 flex items-center justify-center w-6 h-6 rounded-full bg-gradient-to-br from-yellow-400 to-yellow-600 border-2 border-zinc-900 shadow-lg">
          <span className="text-[10px] font-black text-zinc-900">{level}</span>
        </div>
      )}
    </div>
  );
}
