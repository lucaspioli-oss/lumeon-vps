"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { TrendingUp, Flame, Users, Trophy, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface TrendingData {
  topCommunities: Array<{
    id: string;
    slug: string;
    name: string;
    iconEmoji: string | null;
    themeColor: string;
    memberCount: number;
    activityScore: number;
  }>;
  topContributors: Array<{
    reputationPoints: number;
    currentRank: number;
    community: { name: string; themeColor: string; slug: string };
    user: { id: string; name: string | null; username: string | null; image: string | null };
  }>;
  growingCommunities: Array<{
    id: string;
    slug: string;
    name: string;
    iconEmoji: string | null;
    themeColor: string;
    memberCount: number;
    newMembers: number;
  }>;
}

export function CommTrendingPanel() {
  const t = useTranslations("community");
  const [data, setData] = useState<TrendingData | null>(null);

  useEffect(() => {
    fetch("/api/communities/trending")
      .then((r) => r.ok ? r.json() : null)
      .then(setData)
      .catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-surface-card border border-slate-800/60 rounded-2xl p-5">
            <div className="h-4 w-32 bg-slate-800 rounded mb-4 animate-pulse" />
            <div className="space-y-3">
              {[1, 2, 3].map((j) => (
                <div key={j} className="h-10 bg-slate-800/50 rounded animate-pulse" />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Em alta */}
      {data.topCommunities.length > 0 && (
        <Card icon={<Flame className="w-4 h-4" />} title={t("trending.topThisWeek")} accent="#FF2E9F">
          <ul className="space-y-2">
            {data.topCommunities.map((c, i) => (
              <li key={c.id}>
                <Link
                  href={`/comunidade/${c.slug}`}
                  className="group flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-slate-800/50 transition-colors"
                >
                  <span className="text-xs font-mono font-bold text-zinc-600 w-4 text-right">
                    {i + 1}
                  </span>
                  <div
                    className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-lg"
                    style={{
                      background: `${c.themeColor}20`,
                      border: `1px solid ${c.themeColor}40`,
                    }}
                  >
                    {c.iconEmoji ?? "🌐"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div
                      className="text-sm font-bold truncate group-hover:underline"
                      style={{ color: c.themeColor }}
                    >
                      {c.name}
                    </div>
                    <div className="text-xs text-zinc-500">
                      {t("trending.membersCount", { count: c.memberCount })}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-600 group-hover:text-zinc-400" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Top contributors */}
      {data.topContributors.length > 0 && (
        <Card icon={<Trophy className="w-4 h-4" />} title={t("trending.topContributors")} accent="#F59E0B">
          <ul className="space-y-2">
            {data.topContributors.map((m, i) => (
              <li key={m.user.id + m.community.slug}>
                <Link
                  href={m.user.username ? `/u/${m.user.username}` : "#"}
                  className="group flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-slate-800/50 transition-colors"
                >
                  <span className="text-xs font-mono font-bold text-zinc-600 w-4 text-right">
                    {i + 1}
                  </span>
                  <div
                    className="shrink-0 w-9 h-9 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated"
                    style={{
                      border: `2px solid ${m.community.themeColor}`,
                      boxShadow: `0 0 8px ${m.community.themeColor}40`,
                    }}
                  >
                    {m.user.image ? (
                      <Image
                        src={m.user.image}
                        alt=""
                        width={36}
                        height={36}
                        className="object-cover w-full h-full"
                        unoptimized
                      />
                    ) : (
                      <span className="text-xs font-bold text-white">
                        {(m.user.name ?? m.user.username ?? "?")[0]?.toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-zinc-100 truncate group-hover:underline">
                      {m.user.name ?? m.user.username ?? t("detail.anonymous")}
                    </div>
                    <div className="text-xs text-zinc-500 truncate">
                      <span style={{ color: m.community.themeColor }}>{m.community.name}</span>
                      <span className="text-zinc-600 mx-1">·</span>
                      <span className="text-amber-400 font-semibold tabular-nums">
                        {t("trending.points", { count: m.reputationPoints })}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Crescendo */}
      {data.growingCommunities.length > 0 && (
        <Card icon={<TrendingUp className="w-4 h-4" />} title={t("trending.growing")} accent="#10B981">
          <ul className="space-y-2">
            {data.growingCommunities.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/comunidade/${c.slug}`}
                  className="group flex items-center gap-3 p-2 -mx-2 rounded-xl hover:bg-slate-800/50 transition-colors"
                >
                  <div
                    className="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-lg"
                    style={{
                      background: `${c.themeColor}20`,
                      border: `1px solid ${c.themeColor}40`,
                    }}
                  >
                    {c.iconEmoji ?? "🌐"}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-zinc-100 truncate group-hover:underline">
                      {c.name}
                    </div>
                    <div className="text-xs text-emerald-400 font-semibold inline-flex items-center gap-1">
                      <Users className="w-3 h-3" />{t("trending.newThisWeek", { count: c.newMembers })}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Card({
  icon,
  title,
  accent,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-5 relative overflow-hidden">
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-40"
        style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }}
      />
      <div className="flex items-center gap-2 mb-4">
        <div
          className="w-7 h-7 rounded-lg flex items-center justify-center"
          style={{ background: `${accent}20`, color: accent }}
        >
          {icon}
        </div>
        <h3 className="text-sm font-bold text-zinc-200 uppercase tracking-wide">{title}</h3>
      </div>
      {children}
    </div>
  );
}
