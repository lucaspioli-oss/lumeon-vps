"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Home, Compass, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface MyCommunity {
  id: string;
  slug: string;
  name: string;
  iconEmoji: string | null;
  themeColor: string;
  glowColor: string;
  type: "OFFICIAL" | "USER_CREATED";
  myRank: number;
  memberCount: number;
}

interface Props {
  initialCommunities?: MyCommunity[];
}

export function CommDiscordSidebar({ initialCommunities }: Props) {
  const t = useTranslations("community");
  const pathname = usePathname();
  const [communities, setCommunities] = useState<MyCommunity[]>(
    initialCommunities ?? [],
  );

  useEffect(() => {
    // Refetch if no initial (client-only contexts)
    if (initialCommunities) return;
    fetch("/api/communities/me")
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data?.communities) setCommunities(data.communities);
      })
      .catch(() => {});
  }, [initialCommunities]);

  const activeSlug = pathname.match(/^\/comunidade\/([^/]+)/)?.[1];
  const isHome = pathname === "/comunidade";
  const isExplore = pathname === "/comunidade/explorar";

  return (
    <aside
      className={cn(
        "shrink-0 bg-surface-base border-r border-slate-800/60",
        "w-[72px] py-4",
        // Mobile: horizontal scroll bar at top
        "lg:h-screen lg:sticky lg:top-0",
        "lg:flex lg:flex-col lg:items-center lg:gap-3",
        // Mobile: stick to top, horizontal
        "max-lg:fixed max-lg:bottom-16 max-lg:left-0 max-lg:right-0 max-lg:w-full max-lg:h-[68px] max-lg:py-2 max-lg:px-3",
        "max-lg:border-t max-lg:border-b max-lg:border-slate-800/60 max-lg:z-30",
        "max-lg:flex max-lg:flex-row max-lg:items-center max-lg:gap-2 max-lg:overflow-x-auto",
      )}
    >
      {/* Home */}
      <SidebarTab
        href="/comunidade"
        active={isHome}
        ariaLabel={t("sidebar.home")}
        icon={<Home className="w-5 h-5" />}
        color="#8B5CF6"
      />

      {/* Separator */}
      <div className="shrink-0 lg:w-8 lg:h-px lg:my-1 max-lg:h-8 max-lg:w-px bg-slate-700/50" />

      {/* My communities */}
      {communities.map((c) => (
        <SidebarComm
          key={c.id}
          community={c}
          active={activeSlug === c.slug}
        />
      ))}

      {/* Explore */}
      <SidebarTab
        href="/comunidade/explorar"
        active={isExplore}
        ariaLabel={t("sidebar.explore")}
        icon={<Compass className="w-5 h-5" />}
        color="#00E5FF"
        bgClass="bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400"
      />

      {/* Propose */}
      <Link
        href="/comunidade/propor"
        aria-label={t("sidebar.propose")}
        className={cn(
          "group shrink-0 relative flex items-center justify-center transition-all",
          "w-12 h-12 rounded-2xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400",
          "border border-emerald-500/30 hover:border-emerald-500/50",
        )}
      >
        <Plus className="w-5 h-5" />
      </Link>
    </aside>
  );
}

function SidebarTab({
  href,
  active,
  icon,
  ariaLabel,
  color,
  bgClass,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  ariaLabel: string;
  color: string;
  bgClass?: string;
}) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={cn(
        "group shrink-0 relative flex items-center justify-center transition-all rounded-2xl",
        "w-12 h-12",
        bgClass ??
          (active
            ? "bg-primary-500 text-white shadow-lg shadow-primary-500/40"
            : "bg-slate-800/50 hover:bg-primary-500/20 text-zinc-400 hover:text-primary-300"),
      )}
      style={active && !bgClass ? { boxShadow: `0 0 18px ${color}60` } : undefined}
    >
      {/* Active indicator (left bar on lg, top bar on mobile) */}
      {active && (
        <div
          className="absolute lg:-left-3 lg:top-1/2 lg:-translate-y-1/2 lg:w-1 lg:h-7 max-lg:-top-2 max-lg:left-1/2 max-lg:-translate-x-1/2 max-lg:h-1 max-lg:w-7 rounded-full"
          style={{ background: color, boxShadow: `0 0 8px ${color}` }}
        />
      )}
      {icon}
    </Link>
  );
}

function SidebarComm({
  community,
  active,
}: {
  community: MyCommunity;
  active: boolean;
}) {
  return (
    <Link
      href={`/comunidade/${community.slug}`}
      aria-label={community.name}
      title={community.name}
      className={cn(
        "group shrink-0 relative flex items-center justify-center transition-all",
        "w-12 h-12 overflow-hidden",
        active ? "rounded-xl" : "rounded-3xl hover:rounded-xl",
      )}
      style={{
        background: active
          ? `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`
          : `${community.themeColor}20`,
        border: `2px solid ${active ? community.themeColor : "transparent"}`,
        boxShadow: active ? `0 0 18px ${community.themeColor}80` : undefined,
        transition: "all 200ms cubic-bezier(0.4, 0, 0.2, 1)",
      }}
    >
      {/* Active bar indicator */}
      {active && (
        <div
          className="absolute lg:-left-3 lg:top-1/2 lg:-translate-y-1/2 lg:w-1 lg:h-8 max-lg:-top-2 max-lg:left-1/2 max-lg:-translate-x-1/2 max-lg:h-1 max-lg:w-8 rounded-full"
          style={{
            background: community.themeColor,
            boxShadow: `0 0 8px ${community.themeColor}`,
          }}
        />
      )}

      {/* Hover indicator if not active */}
      {!active && (
        <div
          className="absolute lg:-left-3 lg:top-1/2 lg:-translate-y-1/2 lg:w-1 lg:h-4 max-lg:-top-2 max-lg:left-1/2 max-lg:-translate-x-1/2 max-lg:h-1 max-lg:w-4 rounded-full opacity-0 group-hover:opacity-100 transition-opacity"
          style={{ background: community.themeColor }}
        />
      )}

      <span className="text-xl select-none">{community.iconEmoji ?? "🌐"}</span>

      {community.myRank >= 5 && (
        <Sparkles
          className="absolute top-0.5 right-0.5 w-2.5 h-2.5 text-yellow-300"
          style={{ filter: `drop-shadow(0 0 4px ${community.themeColor})` }}
        />
      )}
    </Link>
  );
}
