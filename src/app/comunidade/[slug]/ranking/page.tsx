import { redirect, notFound } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  resolveRankName,
  resolveRankConfig,
} from "@/lib/community";
import { EndorseButton } from "@/components/community/endorse-button";
import { ChevronLeft, Trophy, Crown } from "lucide-react";
import { cn } from "@/lib/utils";

interface PageProps {
  params: Promise<{ slug: string }>;
}

const PAGE_SIZE = 100;

export const dynamic = "force-dynamic";

export default async function CommunityRankingPage({ params }: PageProps) {
  const session = await auth();
  const { slug } = await params;
  if (!session?.user?.id) {
    redirect(`/login?next=/comunidade/${slug}/ranking`);
  }
  const userId = session.user.id;

  const community = await prisma.community.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      iconEmoji: true,
      themeColor: true,
      glowColor: true,
      rankConfig: true,
      memberCount: true,
      status: true,
    },
  });
  if (!community || community.status !== "APPROVED") notFound();

  const t = await getTranslations("community");

  const [members, myEndorsements, myMembership] = await Promise.all([
    prisma.communityMember.findMany({
      where: { communityId: community.id },
      orderBy: { reputationPoints: "desc" },
      take: PAGE_SIZE,
      select: {
        reputationPoints: true,
        currentRank: true,
        joinedAt: true,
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
    prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: community.id, userId } },
      select: { id: true },
    }),
  ]);
  const endorsedSet = new Set(myEndorsements.map((e) => e.toUserId));

  const userIds = members.map((m) => m.user.id);
  const titles = userIds.length
    ? await prisma.userSpecialTitle.findMany({
        where: {
          userId: { in: userIds },
          revokedAt: null,
          OR: [{ communityId: community.id }, { communityId: null }],
        },
        orderBy: { assignedAt: "desc" },
        include: {
          title: {
            select: {
              name: true,
              iconEmoji: true,
              color: true,
              rarity: true,
            },
          },
        },
      })
    : [];
  const titleByUser = new Map<string, typeof titles[number]["title"]>();
  for (const ut of titles) {
    if (!titleByUser.has(ut.userId)) titleByUser.set(ut.userId, ut.title);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 lg:px-8 py-6 lg:py-8">
      <Link
        href={`/comunidade/${community.slug}`}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 mb-5"
      >
        <ChevronLeft className="w-4 h-4" />
        <span style={{ color: community.themeColor }} className="font-semibold">
          {community.iconEmoji} {community.name}
        </span>
      </Link>

      <div className="flex items-center gap-3 mb-6">
        <div
          className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-lg"
          style={{
            background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
            boxShadow: `0 0 20px ${community.themeColor}40`,
          }}
        >
          <Trophy className="w-6 h-6 text-white" />
        </div>
        <div>
          <h1 className="text-2xl lg:text-3xl font-black text-zinc-100 tracking-tight">
            {t("ranking.title")}
          </h1>
          <p className="text-sm text-zinc-400">
            {t("ranking.subtitle", { count: Math.min(PAGE_SIZE, community.memberCount) })}
          </p>
        </div>
      </div>

      {members.length === 0 ? (
        <div className="rounded-2xl bg-surface-card border border-slate-800/60 p-12 text-center">
          <Trophy className="w-12 h-12 mx-auto mb-3 text-zinc-700" />
          <p className="text-zinc-400">
            {t("ranking.emptyBody")}
          </p>
        </div>
      ) : (
        <ol className="rounded-2xl bg-surface-card border border-slate-800/60 divide-y divide-slate-800/60 overflow-hidden">
          {members.map((m, idx) => {
            const isSelf = m.user.id === userId;
            const rankCfg = resolveRankConfig(community.rankConfig, m.currentRank);
            const rankName = resolveRankName(community.rankConfig, m.currentRank);
            const accentColor = rankCfg?.color ?? community.themeColor;
            const specialTitle = titleByUser.get(m.user.id);
            const podium = idx < 3;
            return (
              <li
                key={m.user.id}
                className={cn(
                  "flex items-center gap-3 p-4 transition-colors hover:bg-white/[0.02]",
                  isSelf && "bg-primary-500/5",
                )}
              >
                <div
                  className={cn(
                    "w-9 text-center text-base font-bold tabular-nums shrink-0",
                    idx === 0 && "text-amber-400 text-xl",
                    idx === 1 && "text-zinc-300 text-lg",
                    idx === 2 && "text-amber-700 text-lg",
                    idx >= 3 && "text-zinc-500",
                  )}
                >
                  {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : idx + 1}
                </div>

                <div
                  className={cn(
                    "shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated",
                    podium ? "w-12 h-12" : "w-10 h-10",
                  )}
                  style={
                    m.currentRank >= 3
                      ? {
                          border: `2px solid ${accentColor}`,
                          boxShadow: `0 0 10px ${accentColor}50`,
                        }
                      : { border: "2px solid rgb(63 63 70)" }
                  }
                >
                  {m.user.image ? (
                    <Image
                      src={m.user.image}
                      alt=""
                      width={48}
                      height={48}
                      className="object-cover w-full h-full"
                      unoptimized
                    />
                  ) : (
                    <span className="text-sm font-bold text-white">
                      {(m.user.name ?? m.user.username ?? "?")[0]?.toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-0.5">
                    <Link
                      href={m.user.username ? `/u/${m.user.username}` : "#"}
                      className="font-semibold text-zinc-100 hover:underline truncate"
                      style={
                        m.currentRank >= 4 ? { color: accentColor } : undefined
                      }
                    >
                      {m.user.name ?? m.user.username ?? t("ranking.anonymous")}
                    </Link>
                    {isSelf && (
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary-500/20 text-primary-200 uppercase">
                        {t("ranking.you")}
                      </span>
                    )}
                    {specialTitle && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold border"
                        style={{
                          color: specialTitle.color,
                          borderColor: `${specialTitle.color}80`,
                          backgroundColor: `${specialTitle.color}1a`,
                        }}
                      >
                        {specialTitle.iconEmoji ?? <Crown className="w-2.5 h-2.5" />}
                        {specialTitle.name}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-zinc-500">
                    <span style={{ color: accentColor }} className="font-semibold">
                      {rankName}
                    </span>
                    <span>·</span>
                    <span className="tabular-nums">
                      {t("ranking.points", { count: m.reputationPoints.toLocaleString("pt-BR") })}
                    </span>
                  </div>
                </div>

                {myMembership && !isSelf && (
                  <EndorseButton
                    slug={community.slug}
                    targetUserId={m.user.id}
                    targetName={m.user.name ?? m.user.username ?? t("ranking.memberFallback")}
                    alreadyEndorsed={endorsedSet.has(m.user.id)}
                    isSelf={isSelf}
                    themeColor={community.themeColor}
                    size="md"
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
