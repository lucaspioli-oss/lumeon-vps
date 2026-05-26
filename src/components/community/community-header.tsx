"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { LogIn, LogOut, Trophy, Info, Flame, Loader2, Crown, Users, MessageSquare, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  iconEmoji: string | null;
  themeColor: string;
  glowColor: string;
  type: "OFFICIAL" | "USER_CREATED";
  memberCount: number;
  postCount: number;
  parent?: { slug: string; name: string; iconEmoji: string | null } | null;
}

interface Membership {
  role: string;
  reputationPoints: number;
  currentRank: number;
}

interface Props {
  community: Community;
  initialMembership: Membership | null;
  isLocallyBanned: boolean;
  myRankName: string | null;
  activeTab: "feed" | "trending" | "chat" | "ranking" | "sobre";
}

export function CommunityHeader({
  community,
  initialMembership,
  isLocallyBanned,
  myRankName,
  activeTab,
}: Props) {
  const t = useTranslations("community");
  const router = useRouter();
  const [membership, setMembership] = useState(initialMembership);
  const [memberDelta, setMemberDelta] = useState(0);
  const [joining, setJoining] = useState(false);

  async function toggleJoin() {
    if (joining || isLocallyBanned) return;
    setJoining(true);
    const wasMember = !!membership;
    try {
      const res = await fetch(`/api/communities/${community.slug}/membership`, {
        method: wasMember ? "DELETE" : "POST",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (wasMember) {
        setMembership(null);
        setMemberDelta((d) => d - 1);
      } else {
        setMembership({
          role: "MEMBER",
          reputationPoints: 0,
          currentRank: 1,
          ...(data.membership ?? {}),
        });
        setMemberDelta((d) => d + 1);
      }
      // Refresh sidebar
      router.refresh();
    } finally {
      setJoining(false);
    }
  }

  const memberCount = community.memberCount + memberDelta;

  return (
    <div className="relative">
      {/* Atmospheric background — fundo dark com glow controlado da cor */}
      <div className="relative h-44 lg:h-52 overflow-hidden bg-surface-base">
        {/* radial glow principal — top-left */}
        <div
          className="absolute inset-0"
          style={{
            background: `
              radial-gradient(60% 100% at 15% 0%, ${community.themeColor}40 0%, transparent 55%),
              radial-gradient(50% 90% at 85% 30%, ${community.glowColor}28 0%, transparent 60%),
              radial-gradient(80% 60% at 50% 100%, ${community.themeColor}1A 0%, transparent 70%)
            `,
          }}
        />
        {/* grid pattern sutil — na cor da comunidade, não em branco */}
        <div
          className="absolute inset-0 opacity-[0.08]"
          style={{
            backgroundImage: `linear-gradient(${community.themeColor} 1px, transparent 1px),
              linear-gradient(90deg, ${community.themeColor} 1px, transparent 1px)`,
            backgroundSize: "48px 48px",
            maskImage: "radial-gradient(ellipse 80% 60% at 50% 40%, black 30%, transparent 80%)",
            WebkitMaskImage: "radial-gradient(ellipse 80% 60% at 50% 40%, black 30%, transparent 80%)",
          }}
        />
        {/* diagonal lines accent — adiciona movimento */}
        <div
          className="absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `repeating-linear-gradient(45deg, ${community.themeColor} 0, ${community.themeColor} 1px, transparent 1px, transparent 14px)`,
          }}
        />
        {/* scan-line top */}
        <div
          className="absolute top-0 left-0 right-0 h-px opacity-70"
          style={{ background: `linear-gradient(90deg, transparent, ${community.themeColor}, transparent)` }}
        />
        {/* scan-line bottom — funde no surface-base abaixo */}
        <div
          className="absolute bottom-0 left-0 right-0 h-px opacity-50"
          style={{ background: `linear-gradient(90deg, transparent, ${community.themeColor}80, transparent)` }}
        />
        {/* vinheta inferior — pra suavizar transição ao conteúdo */}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-base via-transparent to-transparent" />
      </div>

      {/* Header content (overlap) */}
      <div className="max-w-7xl mx-auto px-4 lg:px-8 -mt-16 lg:-mt-20 relative">
        <div className="flex flex-col lg:flex-row lg:items-end gap-5 lg:gap-6 mb-6">
          {/* Avatar — sem ring branco, com glow e border na cor */}
          <div className="shrink-0 relative">
            <div
              className="w-24 h-24 lg:w-28 lg:h-28 rounded-3xl flex items-center justify-center text-5xl lg:text-6xl relative overflow-hidden"
              style={{
                background: `
                  radial-gradient(120% 120% at 30% 20%, ${community.themeColor}50 0%, transparent 70%),
                  linear-gradient(180deg, rgba(15,23,42,0.95), rgba(11,15,26,0.98))
                `,
                border: `1.5px solid ${community.themeColor}90`,
                boxShadow: `
                  0 0 32px ${community.themeColor}60,
                  0 0 0 1px ${community.themeColor}30,
                  inset 0 0 20px ${community.themeColor}15,
                  0 10px 30px rgba(0,0,0,0.5)
                `,
              }}
            >
              {/* shine sutil */}
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  background: `linear-gradient(135deg, ${community.glowColor}60 0%, transparent 50%)`,
                }}
              />
              <span className="relative">{community.iconEmoji ?? "🌐"}</span>
            </div>
            {community.type === "OFFICIAL" && (
              <div
                className="absolute -bottom-1.5 -right-1.5 w-9 h-9 rounded-full flex items-center justify-center"
                style={{
                  background: "linear-gradient(135deg, #FCD34D, #F59E0B)",
                  boxShadow: "0 0 16px rgba(245,158,11,0.6), 0 0 0 2px rgba(11,15,26,1)",
                }}
                title="Comunidade oficial"
              >
                <Crown className="w-4 h-4" style={{ color: "#78350F" }} />
              </div>
            )}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            {/* Sub-info row — chips elegantes */}
            <div className="flex items-center gap-2 mb-2.5 flex-wrap">
              {community.type === "OFFICIAL" && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest"
                  style={{
                    background: "linear-gradient(135deg, rgba(245,158,11,0.18), rgba(217,119,6,0.10))",
                    color: "#FCD34D",
                    border: "1px solid rgba(245,158,11,0.4)",
                    textShadow: "0 0 8px rgba(245,158,11,0.5)",
                  }}
                >
                  <Crown className="w-2.5 h-2.5" />
                  {t("header.official")}
                </span>
              )}
              {membership && (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border border-emerald-400/40"
                >
                  ✓ {t("header.member")}
                </span>
              )}
              {community.parent && (
                <Link
                  href={`/comunidade/${community.parent.slug}`}
                  className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
                >
                  ↳ {community.parent.iconEmoji} {community.parent.name}
                </Link>
              )}
            </div>

            <h1
              className="text-3xl lg:text-5xl font-black tracking-tight mb-2 leading-[0.95]"
              style={{
                color: community.themeColor,
                textShadow: `0 0 24px ${community.themeColor}30`,
              }}
            >
              {community.name}
            </h1>
            <p className="text-sm lg:text-base text-zinc-400 max-w-3xl leading-relaxed mb-3">
              {community.description}
            </p>

            {/* Stats — chips com sutil borda */}
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/40 border border-slate-700/50 text-xs">
                <Users className="w-3.5 h-3.5 text-zinc-500" />
                <strong className="text-zinc-200 tabular-nums">
                  {memberCount.toLocaleString("pt-BR")}
                </strong>
                <span className="text-zinc-500">{t("header.members")}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/40 border border-slate-700/50 text-xs">
                <MessageSquare className="w-3.5 h-3.5 text-zinc-500" />
                <strong className="text-zinc-200 tabular-nums">
                  {community.postCount.toLocaleString("pt-BR")}
                </strong>
                <span className="text-zinc-500">{t("header.posts")}</span>
              </span>
              {membership && (
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold"
                  style={{
                    background: `${community.themeColor}15`,
                    border: `1px solid ${community.themeColor}40`,
                    color: community.themeColor,
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {myRankName ?? `R${membership.currentRank}`}
                  <span className="opacity-60">·</span>
                  <span className="tabular-nums">{membership.reputationPoints} pts</span>
                </span>
              )}
            </div>
          </div>

          {/* Action button */}
          <div className="flex items-center gap-2 shrink-0">
            {isLocallyBanned ? (
              <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 text-rose-300 text-sm font-bold border border-rose-500/40">
                {t("header.banned")}
              </div>
            ) : (
              <button
                onClick={toggleJoin}
                disabled={joining}
                className={cn(
                  "inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-black uppercase tracking-wider transition-all disabled:opacity-50",
                  membership
                    ? "bg-slate-800/60 hover:bg-rose-500/15 text-zinc-300 hover:text-rose-300 border border-slate-700"
                    : "text-white",
                )}
                style={
                  !membership
                    ? {
                        background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
                        boxShadow: `0 0 24px ${community.themeColor}60, inset 0 1px 0 rgba(255,255,255,0.2)`,
                      }
                    : undefined
                }
              >
                {joining ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : membership ? (
                  <>
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:inline">{t("header.leave")}</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    {t("header.join")}
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Tabs */}
        <div className="border-b border-slate-800/80 -mx-4 lg:-mx-8 px-4 lg:px-8">
          <nav className="flex items-center gap-1 overflow-x-auto">
            <Tab
              href={`/comunidade/${community.slug}`}
              active={activeTab === "feed"}
              accent={community.themeColor}
              icon={<MessageSquare className="w-4 h-4" />}
              label={t("header.tabs.feed")}
            />
            <Tab
              href={`/comunidade/${community.slug}?sort=trending`}
              active={activeTab === "trending"}
              accent={community.themeColor}
              icon={<Flame className="w-4 h-4" />}
              label={t("header.tabs.trending")}
            />
            <Tab
              href={`/comunidade/${community.slug}/ranking`}
              active={activeTab === "ranking"}
              accent={community.themeColor}
              icon={<Trophy className="w-4 h-4" />}
              label={t("header.tabs.ranking")}
            />
            <Tab
              href={`/comunidade/${community.slug}/sobre`}
              active={activeTab === "sobre"}
              accent={community.themeColor}
              icon={<Info className="w-4 h-4" />}
              label={t("header.tabs.about")}
            />
          </nav>
        </div>
      </div>
    </div>
  );
}

function Tab({
  href,
  active,
  icon,
  label,
  accent,
}: {
  href: string;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  accent: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "relative inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold transition-colors whitespace-nowrap",
        active ? "text-zinc-100" : "text-zinc-500 hover:text-zinc-300",
      )}
    >
      {icon}
      {label}
      {active && (
        <div
          className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full"
          style={{ background: accent, boxShadow: `0 0 8px ${accent}` }}
        />
      )}
    </Link>
  );
}
