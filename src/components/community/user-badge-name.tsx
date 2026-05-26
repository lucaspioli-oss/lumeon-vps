"use client";

/**
 * UserBadgeName — render visual unificado para nome+avatar de membro de comunidade.
 *
 * Aplica:
 *  - Avatar com borda baseada em rank/título
 *  - Nome com text-gradient ou shimmer (Rank 5)
 *  - Badge ao lado do nome (rank ou título especial)
 *
 * Spec: docs/COMUNIDADE-FEATURE.md
 */

import Link from "next/link";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Crown, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

export type SpecialTitleAnimation =
  | "NONE"
  | "PULSE"
  | "SHIMMER"
  | "HOLOGRAPHIC"
  | "FIRE"
  | "ICE"
  | "ELECTRIC";

export interface SpecialTitleData {
  name: string;
  iconEmoji?: string | null;
  color: string;
  glowColor: string;
  animationType?: SpecialTitleAnimation;
  rarity?: "SPECIAL" | "RARE" | "EPIC" | "LEGENDARY";
}

export interface UserBadgeNameProps {
  user: {
    id: string;
    name?: string | null;
    username?: string | null;
    image?: string | null;
  };
  /** 1-5, ou null/undefined se não é membro da comunidade */
  rank?: number | null;
  rankName?: string | null;
  rankColor?: string | null;
  /** Sobrescreve rank visual quando atribuído por admin */
  specialTitle?: SpecialTitleData | null;
  /** Tamanho geral. md = default. */
  size?: "xs" | "sm" | "md" | "lg";
  /** Se false, esconde avatar e mostra só nome+badge */
  showAvatar?: boolean;
  /** Se true, nome vira link pro perfil público (/u/[username]) */
  linkToProfile?: boolean;
  /** Se true, layout vertical (avatar em cima, nome embaixo) */
  vertical?: boolean;
  className?: string;
}

const SIZE_CONFIG = {
  xs: { avatar: 24, badge: "text-[10px] px-1.5 py-0.5", name: "text-xs" },
  sm: { avatar: 32, badge: "text-[10px] px-2 py-0.5", name: "text-sm" },
  md: { avatar: 40, badge: "text-xs px-2 py-0.5", name: "text-sm font-semibold" },
  lg: { avatar: 56, badge: "text-sm px-2.5 py-1", name: "text-base font-bold" },
} as const;

/** Mapeia "subtle"|"soft"|"medium"|"strong"|"intense" pra box-shadow estático */
function glowStyle(rank: number, color: string): React.CSSProperties {
  const intensities: Record<number, string> = {
    1: "none",
    2: `0 0 4px ${color}40`,
    3: `0 0 8px ${color}60, 0 0 14px ${color}30`,
    4: `0 0 10px ${color}80, 0 0 20px ${color}40`,
    5: `0 0 14px ${color}, 0 0 28px ${color}80`,
  };
  return { boxShadow: intensities[rank] ?? "none" };
}

/** Gradient pro nome baseado no rank */
function nameGradient(rank: number, color: string): React.CSSProperties {
  if (rank < 2) return {};
  if (rank === 5) return {}; // shimmer class faz o trabalho
  return {
    background: `linear-gradient(90deg, ${color}, ${color}cc, ${color})`,
    WebkitBackgroundClip: "text",
    backgroundClip: "text",
    WebkitTextFillColor: "transparent",
    color: "transparent",
  };
}

export function UserBadgeName({
  user,
  rank,
  rankName,
  rankColor,
  specialTitle,
  size = "md",
  showAvatar = true,
  linkToProfile = false,
  vertical = false,
  className,
}: UserBadgeNameProps) {
  const t = useTranslations("community.userBadge");
  const sizeCfg = SIZE_CONFIG[size];
  const effectiveRank = rank ?? 1;
  const isRank5 = effectiveRank === 5;
  const hasSpecial = !!specialTitle;
  const displayColor =
    specialTitle?.color ?? rankColor ?? "#94a3b8";

  // Avatar
  const avatarContent = (
    <div
      className={cn(
        "relative inline-flex items-center justify-center shrink-0 overflow-hidden rounded-full bg-surface-elevated",
        isRank5 && "community-rank5-border",
      )}
      style={{
        width: sizeCfg.avatar,
        height: sizeCfg.avatar,
      }}
    >
      <div
        className="relative rounded-full overflow-hidden flex items-center justify-center"
        style={{
          width: isRank5 ? sizeCfg.avatar - 6 : sizeCfg.avatar,
          height: isRank5 ? sizeCfg.avatar - 6 : sizeCfg.avatar,
          margin: isRank5 ? "3px" : 0,
          ...(!isRank5 && effectiveRank >= 2
            ? { border: `2px solid ${displayColor}`, ...glowStyle(effectiveRank, displayColor) }
            : effectiveRank === 1
              ? { border: "2px solid rgb(63 63 70)" }
              : {}),
          // Special title sobrescreve borda
          ...(hasSpecial
            ? {
                border: `2px solid ${specialTitle!.color}`,
                boxShadow: `0 0 12px ${specialTitle!.glowColor}, 0 0 24px ${specialTitle!.glowColor}80`,
              }
            : {}),
        }}
      >
        {user.image ? (
          <Image
            src={user.image}
            alt={user.name ?? t("avatarAlt")}
            width={sizeCfg.avatar}
            height={sizeCfg.avatar}
            className="object-cover w-full h-full"
            unoptimized
          />
        ) : (
          <span
            className="font-bold text-white"
            style={{ fontSize: sizeCfg.avatar * 0.4 }}
          >
            {(user.name ?? user.username ?? "?")[0]?.toUpperCase()}
          </span>
        )}
      </div>
    </div>
  );

  // Name
  const nameNode = (
    <span
      className={cn(
        "truncate",
        sizeCfg.name,
        isRank5 && "community-name-shimmer",
      )}
      style={!isRank5 ? nameGradient(effectiveRank, displayColor) : undefined}
    >
      {user.name ?? user.username ?? t("anonymous")}
    </span>
  );

  const nameWrapper = linkToProfile && user.username ? (
    <Link
      href={`/u/${user.username}`}
      className="hover:underline focus:outline-none focus:ring-2 focus:ring-primary-500/40 rounded"
    >
      {nameNode}
    </Link>
  ) : (
    nameNode
  );

  // Badge (especial OU rank)
  const badgeNode = hasSpecial ? (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap relative",
        sizeCfg.badge,
        specialTitle!.animationType === "PULSE" && "community-title-pulse",
      )}
      style={{
        color: specialTitle!.color,
        borderColor: `${specialTitle!.color}80`,
        backgroundColor: `${specialTitle!.color}15`,
      }}
    >
      {specialTitle!.iconEmoji ? (
        <span aria-hidden>{specialTitle!.iconEmoji}</span>
      ) : (
        <Crown className="w-3 h-3" />
      )}
      {specialTitle!.name}
      {specialTitle!.rarity === "LEGENDARY" && (
        <Sparkles
          className="w-3 h-3 community-sparkle"
          style={{ color: specialTitle!.glowColor }}
        />
      )}
    </span>
  ) : effectiveRank >= 2 && rankName ? (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap",
        sizeCfg.badge,
        isRank5 && "community-title-pulse",
      )}
      style={{
        color: displayColor,
        borderColor: `${displayColor}66`,
        backgroundColor: `${displayColor}1a`,
      }}
    >
      {isRank5 && <Crown className="w-3 h-3" />}
      {rankName}
    </span>
  ) : null;

  return (
    <div
      className={cn(
        "inline-flex min-w-0",
        vertical
          ? "flex-col items-center gap-1 text-center"
          : "items-center gap-2",
        className,
      )}
    >
      {showAvatar && avatarContent}
      <div
        className={cn(
          "min-w-0 inline-flex",
          vertical ? "flex-col items-center gap-0.5" : "items-center gap-2",
        )}
      >
        {nameWrapper}
        {badgeNode}
      </div>
    </div>
  );
}
