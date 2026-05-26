import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  isUserBannedFromCommunity,
  resolveRankName,
} from "@/lib/community";
import { isAdmin } from "@/lib/admin";
import { CommunityHeader } from "@/components/community/community-header";
import { CommunityFeedClient } from "@/components/community/community-feed-client";
import { EndorseButton } from "@/components/community/endorse-button";
import { OnlineDot } from "@/components/presence/online-indicator";
import { CommunityChat } from "@/components/community/community-chat";
import { CommunityChatMobileCard } from "@/components/community/community-chat-mobile-card";
import { Trophy } from "lucide-react";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ sort?: string }>;
}

export const dynamic = "force-dynamic";

export default async function CommunityDetailPage({ params, searchParams }: PageProps) {
  const session = await auth();
  const { slug } = await params;
  if (!session?.user?.id) {
    redirect(`/login?next=/comunidade/${slug}`);
  }

  const userId = session.user.id;
  const { sort } = await searchParams;
  const t = await getTranslations("community");

  const community = await prisma.community.findUnique({
    where: { slug },
    include: {
      parent: { select: { slug: true, name: true, iconEmoji: true } },
      children: {
        where: { status: "APPROVED" },
        select: {
          id: true,
          slug: true,
          name: true,
          iconEmoji: true,
          themeColor: true,
          memberCount: true,
        },
        orderBy: { memberCount: "desc" },
        take: 8,
      },
    },
  });

  if (!community) notFound();
  if (community.status !== "APPROVED" && community.createdById !== userId) {
    notFound();
  }

  const [localBan, membership, leaderboard, myEndorsements, viewer] = await Promise.all([
    isUserBannedFromCommunity(userId, community.id),
    prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: community.id, userId } },
      select: {
        role: true,
        reputationPoints: true,
        currentRank: true,
        joinedAt: true,
      },
    }),
    prisma.communityMember.findMany({
      where: { communityId: community.id },
      orderBy: { reputationPoints: "desc" },
      take: 8,
      select: {
        reputationPoints: true,
        currentRank: true,
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
      },
    }),
    prisma.communityEndorsement.findMany({
      where: { communityId: community.id, fromUserId: userId },
      select: { toUserId: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true, username: true, image: true },
    }),
  ]);
  const endorsedSet = new Set(myEndorsements.map((e) => e.toUserId));
  const viewerIsAdmin = isAdmin(viewer?.email);
  const canPost = !!membership && !localBan;
  const myRankName = membership
    ? resolveRankName(community.rankConfig, membership.currentRank)
    : null;

  return (
    <div className="pb-12">
      <CommunityHeader
        community={{
          id: community.id,
          slug: community.slug,
          name: community.name,
          description: community.description,
          iconEmoji: community.iconEmoji,
          themeColor: community.themeColor,
          glowColor: community.glowColor,
          type: community.type,
          memberCount: community.memberCount,
          postCount: community.postCount,
          parent: community.parent,
        }}
        initialMembership={membership}
        isLocallyBanned={localBan}
        myRankName={myRankName}
        activeTab={sort === "trending" ? "trending" : "feed"}
      />

      <div className="max-w-7xl mx-auto px-4 lg:px-8 mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 lg:gap-8">
          {/* Feed */}
          <main className="min-w-0">
            {/* Acesso ao chat — mobile (no desktop o chat fica na lateral) */}
            <CommunityChatMobileCard
              slug={community.slug}
              themeColor={community.themeColor}
              glowColor={community.glowColor}
              className="block lg:hidden mb-4"
            />
            <CommunityFeedClient
              community={{
                id: community.id,
                slug: community.slug,
                name: community.name,
                iconEmoji: community.iconEmoji,
                themeColor: community.themeColor,
                glowColor: community.glowColor,
              }}
              rankConfig={community.rankConfig}
              canPost={canPost}
              isMember={!!membership}
              isLocallyBanned={localBan}
              initialSort={sort === "trending" ? "trending" : "hot"}
            />
          </main>

          {/* Sidebar */}
          <aside className="space-y-4 hidden lg:block">
            {/* Chat ao vivo (desktop) */}
            <CommunityChat
              communityId={community.id}
              slug={community.slug}
              themeColor={community.themeColor}
              glowColor={community.glowColor}
              canPost={canPost}
              currentUser={{
                id: userId,
                name: viewer?.name ?? null,
                username: viewer?.username ?? null,
                image: viewer?.image ?? null,
              }}
              heightClass="h-[560px]"
            />

            {/* Top membros */}
            {leaderboard.length > 0 && (
              <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-5 relative overflow-hidden">
                <div
                  className="absolute top-0 left-0 right-0 h-px"
                  style={{ background: `linear-gradient(90deg, transparent, ${community.themeColor}, transparent)` }}
                />
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-bold inline-flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    {t("detail.topMembers")}
                  </h3>
                  <Link
                    href={`/comunidade/${community.slug}/ranking`}
                    className="text-xs text-zinc-400 hover:text-zinc-200"
                  >
                    {t("detail.seeAll")}
                  </Link>
                </div>
                <ul className="space-y-2">
                  {leaderboard.map((m, idx) => {
                    const isSelf = m.user.id === userId;
                    return (
                      <li key={m.user.id} className="flex items-center gap-2 text-sm">
                        <span className="text-[10px] font-bold text-zinc-600 w-4 text-right tabular-nums shrink-0">
                          {idx + 1}
                        </span>
                        <div className="relative shrink-0">
                          <div
                            className="w-7 h-7 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated"
                            style={
                              m.currentRank >= 3
                                ? {
                                    border: `1.5px solid ${community.themeColor}`,
                                    boxShadow: `0 0 6px ${community.themeColor}40`,
                                  }
                                : { border: "1.5px solid rgb(63 63 70)" }
                            }
                          >
                            {m.user.image ? (
                              <Image
                                src={m.user.image}
                                alt=""
                                width={28}
                                height={28}
                                className="object-cover w-full h-full"
                                unoptimized
                              />
                            ) : (
                              <span className="text-[10px] font-bold text-white">
                                {(m.user.name ?? m.user.username ?? "?")[0]?.toUpperCase()}
                              </span>
                            )}
                          </div>
                          <OnlineDot userId={m.user.id} className="-bottom-0.5 -right-0.5" size={9} />
                        </div>
                        <Link
                          href={m.user.username ? `/u/${m.user.username}` : "#"}
                          className="flex-1 min-w-0 truncate text-zinc-200 hover:text-white transition-colors text-xs"
                          style={
                            m.currentRank >= 4
                              ? { color: community.themeColor, fontWeight: 600 }
                              : undefined
                          }
                        >
                          {m.user.name ?? m.user.username ?? t("detail.anonymous")}
                        </Link>
                        <span className="text-[10px] text-amber-400 font-bold tabular-nums">
                          {m.reputationPoints}
                        </span>
                        {membership && !isSelf && (
                          <EndorseButton
                            slug={community.slug}
                            targetUserId={m.user.id}
                            targetName={m.user.name ?? m.user.username ?? t("detail.memberFallback")}
                            alreadyEndorsed={endorsedSet.has(m.user.id)}
                            isSelf={isSelf}
                            themeColor={community.themeColor}
                            size="sm"
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Subcomunidades (se houver) */}
            {community.children.length > 0 && (
              <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-5">
                <h3 className="text-xs uppercase tracking-wider text-zinc-400 font-bold mb-3">
                  {t("detail.subcommunities")}
                </h3>
                <ul className="space-y-1">
                  {community.children.map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/comunidade/${c.slug}`}
                        className="group flex items-center gap-2 px-2 py-2 rounded-lg hover:bg-slate-800/40 transition-colors text-sm"
                      >
                        <span className="text-base">{c.iconEmoji ?? "🌐"}</span>
                        <span
                          className="flex-1 min-w-0 truncate text-zinc-300 group-hover:text-zinc-100 transition-colors"
                          style={{ color: c.themeColor }}
                        >
                          {c.name}
                        </span>
                        <span className="text-[10px] text-zinc-500 tabular-nums">
                          {c.memberCount}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
