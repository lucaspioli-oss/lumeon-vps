import { redirect } from "next/navigation";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isUserGloballyBanned } from "@/lib/community";
import { CommunityFilters } from "@/components/community/community-filters";
import { CommWhatsAppBanner } from "@/components/community/comm-whatsapp-banner";
import { Plus, Users, MessageSquare, Sparkles, Compass, Crown, TrendingUp, Flame } from "lucide-react";
import type { CommunityModule, CommunityType } from "@prisma/client";

interface PageProps {
  searchParams: Promise<{
    module?: string;
    type?: string;
    q?: string;
  }>;
}

export const dynamic = "force-dynamic";

const TRENDING_WINDOW_HOURS = 24 * 7;

export default async function ComunidadeExplorarPage({ searchParams }: PageProps) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/comunidade/explorar");

  const userId = session.user.id;
  const params = await searchParams;
  const t = await getTranslations("community");
  const cardLabels = {
    official: t("explore.official"),
    member: t("explore.member"),
    join: t("explore.join"),
    members: t("card.members"),
    posts: t("card.posts"),
  };

  if (await isUserGloballyBanned(userId)) {
    redirect("/comunidade");
  }

  const moduleFilter = (params.module as CommunityModule | undefined) || undefined;
  const typeFilter = (params.type as CommunityType | undefined) || undefined;
  const q = params.q?.trim();
  const hasFilters = !!(moduleFilter || typeFilter || q);

  const [allCommunities, memberships, trendingRaw] = await Promise.all([
    prisma.community.findMany({
      where: {
        status: "APPROVED",
        ...(moduleFilter ? { moduleType: moduleFilter } : {}),
        ...(typeFilter ? { type: typeFilter } : {}),
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      orderBy: [{ type: "asc" }, { memberCount: "desc" }],
      select: communitySelect,
    }),
    prisma.communityMember.findMany({
      where: { userId },
      select: { communityId: true },
    }),
    // Em alta (skip se com filtros)
    !hasFilters
      ? prisma.communityPost.groupBy({
          by: ["communityId"],
          where: {
            deletedAt: null,
            createdAt: { gte: new Date(Date.now() - TRENDING_WINDOW_HOURS * 3600 * 1000) },
          },
          _count: { _all: true },
          _sum: { likeCount: true, commentCount: true },
          orderBy: { _count: { id: "desc" } },
          take: 5,
        })
      : Promise.resolve([] as Array<{ communityId: string; _count: { _all: number }; _sum: { likeCount: number | null; commentCount: number | null } }>),
  ]);
  const memberSet = new Set(memberships.map((m) => m.communityId));

  // Trending lookup
  const trendingIds = trendingRaw.map((t) => t.communityId);
  const trendingComms = trendingIds.length
    ? await prisma.community.findMany({
        where: { id: { in: trendingIds }, status: "APPROVED" },
        select: communitySelect,
      })
    : [];
  const trendingMap = new Map(trendingComms.map((c) => [c.id, c]));
  const trendingTop = trendingRaw
    .map((t) => {
      const c = trendingMap.get(t.communityId);
      if (!c) return null;
      return c;
    })
    .filter(Boolean) as typeof trendingComms;

  // Split: official vs user-created
  const official = allCommunities.filter((c) => c.type === "OFFICIAL");
  const userCreated = allCommunities.filter((c) => c.type === "USER_CREATED");

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 lg:py-8">
      {/* WhatsApp group banner */}
      <div className="mb-6">
        <CommWhatsAppBanner />
      </div>

      {/* Header */}
      <div className="mb-6 lg:mb-8 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-500 to-primary-500 flex items-center justify-center shadow-lg shadow-cyan-500/40">
              <Compass className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-2xl lg:text-3xl font-black text-zinc-100 tracking-tight">
              {t("explore.title")}
            </h1>
          </div>
          <p className="text-sm lg:text-base text-zinc-400 ml-13">
            {t("explore.subtitle")}
          </p>
        </div>

        <Link
          href="/comunidade/propor"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary-500/15 hover:bg-primary-500/25 border border-primary-500/40 text-sm font-bold text-primary-300 transition-colors"
        >
          <Plus className="w-4 h-4" />
          {t("explore.propose")}
        </Link>
      </div>

      {/* Filters */}
      <CommunityFilters
        currentModule={moduleFilter ?? null}
        currentType={typeFilter ?? null}
        currentQuery={q ?? ""}
      />

      {/* Em alta (only without filters) */}
      {!hasFilters && trendingTop.length > 0 && (
        <section className="mb-10">
          <div className="flex items-center gap-2 mb-4">
            <Flame className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg font-bold text-zinc-100">{t("explore.trendingThisWeek")}</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {trendingTop.slice(0, 5).map((c) => (
              <CommunityCardCompact
                key={c.id}
                community={c}
                isMember={memberSet.has(c.id)}
                labels={cardLabels}
              />
            ))}
          </div>
        </section>
      )}

      {/* Resultado / Todas */}
      {allCommunities.length === 0 ? (
        <div className="text-center py-16">
          <Sparkles className="w-12 h-12 mx-auto mb-4 text-zinc-700" />
          <p className="text-zinc-400">{t("explore.noResults")}</p>
        </div>
      ) : (
        <>
          {official.length > 0 && (
            <section className="mb-10">
              <div className="flex items-center gap-2 mb-4">
                <Crown className="w-5 h-5 text-amber-400" />
                <h2 className="text-lg font-bold text-zinc-100">{t("explore.officialCommunities")}</h2>
                <span className="text-xs text-zinc-500">({official.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {official.map((c) => (
                  <CommunityCardFull
                    key={c.id}
                    community={c}
                    isMember={memberSet.has(c.id)}
                    labels={cardLabels}
                  />
                ))}
              </div>
            </section>
          )}

          {userCreated.length > 0 && (
            <section>
              <div className="flex items-center gap-2 mb-4">
                <Users className="w-5 h-5 text-emerald-400" />
                <h2 className="text-lg font-bold text-zinc-100">{t("explore.userCreatedCommunities")}</h2>
                <span className="text-xs text-zinc-500">({userCreated.length})</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {userCreated.map((c) => (
                  <CommunityCardFull
                    key={c.id}
                    community={c}
                    isMember={memberSet.has(c.id)}
                    labels={cardLabels}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

const communitySelect = {
  id: true,
  slug: true,
  name: true,
  description: true,
  iconEmoji: true,
  themeColor: true,
  glowColor: true,
  moduleType: true,
  type: true,
  memberCount: true,
  postCount: true,
} as const;

type CommunityCard = {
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
};

type CardLabels = {
  official: string;
  member: string;
  join: string;
  members: string;
  posts: string;
};

function CommunityCardCompact({
  community: c,
  isMember,
}: {
  community: CommunityCard;
  isMember: boolean;
  labels: CardLabels;
}) {
  return (
    <Link
      href={`/comunidade/${c.slug}`}
      className="group relative rounded-2xl p-4 transition-all overflow-hidden border border-slate-800/60 hover:border-slate-700"
      style={{
        background: `
          radial-gradient(120% 80% at 0% 0%, ${c.themeColor}14 0%, transparent 55%),
          linear-gradient(180deg, rgba(15,23,42,0.85) 0%, rgba(11,15,26,0.92) 100%)
        `,
        boxShadow: `inset 3px 0 0 ${c.themeColor}`,
      }}
    >
      {/* scan-line top (sempre visível, intensifica no hover) */}
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-30 group-hover:opacity-100 transition-opacity"
        style={{ background: `linear-gradient(90deg, transparent, ${c.themeColor}, transparent)` }}
      />
      {/* grid pattern sutil */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(${c.themeColor} 1px, transparent 1px), linear-gradient(90deg, ${c.themeColor} 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
        }}
      />
      <div className="relative flex items-center gap-3">
        <div
          className="w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 transition-transform group-hover:scale-105"
          style={{
            background: `linear-gradient(135deg, ${c.themeColor}25, ${c.glowColor}15)`,
            border: `1px solid ${c.themeColor}50`,
            boxShadow: `0 0 16px ${c.themeColor}30, inset 0 0 12px ${c.themeColor}10`,
          }}
        >
          {c.iconEmoji ?? "🌐"}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5">
            <div
              className="text-sm font-bold truncate"
              style={{ color: c.themeColor }}
            >
              {c.name}
            </div>
            {isMember && (
              <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-px rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 shrink-0">
                ✓
              </span>
            )}
          </div>
          <div className="text-[11px] text-zinc-500 tabular-nums mt-0.5 flex items-center gap-1.5">
            <Users className="w-3 h-3" />
            <span>{c.memberCount.toLocaleString("pt-BR")}</span>
            <span className="text-zinc-700">·</span>
            <MessageSquare className="w-3 h-3" />
            <span>{c.postCount.toLocaleString("pt-BR")}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

function CommunityCardFull({
  community: c,
  isMember,
  labels,
}: {
  community: CommunityCard;
  isMember: boolean;
  labels: CardLabels;
}) {
  return (
    <Link
      href={`/comunidade/${c.slug}`}
      className="group relative rounded-2xl overflow-hidden border border-slate-800/60 hover:border-slate-700 transition-all"
      style={{
        background: `
          radial-gradient(140% 90% at 0% 0%, ${c.themeColor}1F 0%, transparent 55%),
          radial-gradient(120% 80% at 100% 100%, ${c.glowColor}14 0%, transparent 60%),
          linear-gradient(180deg, rgba(15,23,42,0.92) 0%, rgba(11,15,26,0.96) 100%)
        `,
        boxShadow: `inset 3px 0 0 ${c.themeColor}, 0 1px 0 rgba(255,255,255,0.02)`,
      }}
    >
      {/* scan-line top */}
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-40 group-hover:opacity-100 transition-opacity"
        style={{ background: `linear-gradient(90deg, transparent, ${c.themeColor}, transparent)` }}
      />
      {/* grid pattern sutil */}
      <div
        className="absolute inset-0 opacity-[0.035] pointer-events-none"
        style={{
          backgroundImage: `linear-gradient(${c.themeColor} 1px, transparent 1px), linear-gradient(90deg, ${c.themeColor} 1px, transparent 1px)`,
          backgroundSize: "32px 32px",
        }}
      />
      {/* glow blob bottom-right */}
      <div
        className="absolute -bottom-12 -right-12 w-40 h-40 rounded-full opacity-20 group-hover:opacity-30 transition-opacity pointer-events-none blur-3xl"
        style={{ background: c.glowColor }}
      />

      <div className="relative p-5">
        {/* Top row: icon + badges */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div
            className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl shrink-0 transition-transform group-hover:scale-105"
            style={{
              background: `linear-gradient(135deg, ${c.themeColor}30, ${c.glowColor}18)`,
              border: `1px solid ${c.themeColor}60`,
              boxShadow: `0 0 22px ${c.themeColor}40, inset 0 0 16px ${c.themeColor}15`,
            }}
          >
            {c.iconEmoji ?? "🌐"}
          </div>
          <div className="flex flex-col items-end gap-1.5 shrink-0">
            {c.type === "OFFICIAL" && (
              <span
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider"
                style={{
                  background: "linear-gradient(135deg, rgba(245,158,11,0.15), rgba(217,119,6,0.08))",
                  color: "#FCD34D",
                  border: "1px solid rgba(245,158,11,0.35)",
                  textShadow: "0 0 8px rgba(245,158,11,0.5)",
                }}
              >
                <Crown className="w-2.5 h-2.5" />
                {labels.official}
              </span>
            )}
            {isMember && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-300 border border-emerald-400/40">
                ✓ {labels.member}
              </span>
            )}
          </div>
        </div>

        {/* Nome */}
        <h3
          className="text-lg font-black tracking-tight mb-1.5 leading-tight"
          style={{ color: c.themeColor }}
        >
          {c.name}
        </h3>

        {/* Descrição */}
        <p className="text-sm text-zinc-400 line-clamp-2 leading-relaxed mb-4 min-h-[2.5rem]">
          {c.description}
        </p>

        {/* Footer: stats + CTA hint */}
        <div className="flex items-center justify-between pt-3 border-t border-slate-800/60">
          <div className="flex items-center gap-3 text-xs text-zinc-500 tabular-nums">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />
              <span className="font-semibold text-zinc-300">
                {c.memberCount.toLocaleString("pt-BR")}
              </span>
            </span>
            <span className="text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="font-semibold text-zinc-300">
                {c.postCount.toLocaleString("pt-BR")}
              </span>
            </span>
          </div>
          <span
            className="text-[10px] font-bold uppercase tracking-wider opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center gap-1"
            style={{ color: c.themeColor }}
          >
            {labels.join}
            <span className="text-base leading-none">›</span>
          </span>
        </div>
      </div>
    </Link>
  );
}
