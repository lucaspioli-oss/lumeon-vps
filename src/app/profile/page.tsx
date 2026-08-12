import { redirect } from "next/navigation";
import { getTranslations, getLocale } from "next-intl/server";
import { getIntlLocale } from "@/lib/date-locale";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getLevelInfo } from "@/lib/levels";
import { BADGES, BADGE_RARITY_CONFIG } from "@/lib/constants";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { BadgeGrid } from "@/components/profile/badge-grid";
import { FriendsSection } from "@/components/social/friends-section";
import { ProfileUsernameGuard } from "./profile-username-guard";
import { TrendingUp, Flame, Calendar, Star, Shield, Trophy, ChevronRight, MessageCircle, Castle } from "lucide-react";
import Link from "next/link";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { BadgeWithStatus, BadgeRarity, RoomRarity } from "@/types";

export default async function ProfilePage() {
  const t = await getTranslations("profile");
  const intlLocale = getIntlLocale(await getLocale());
  const session = await auth();

  if (!session?.user?.id) {
    redirect("/login");
  }

  // Busca dados do usuário
  let user, userBadges, userRoom, totalDays, completedDays, habitsAgg;
  try {
    user = await prisma.user.findUnique({
      where: { id: session.user.id },
      include: { stats: true },
    });

    if (!user || !user.stats) redirect("/dash");

    [userBadges, userRoom, [totalDays, completedDays, habitsAgg]] = await Promise.all([
      prisma.userBadge.findMany({ where: { userId: session.user.id } }),
      prisma.userRoom.findUnique({
        where: { userId: session.user.id },
        include: {
          template: { select: { name: true, rarity: true, previewUrl: true, thumbnailUrl: true } },
          character: { select: { name: true } },
        },
      }),
      Promise.all([
        prisma.day.count({ where: { userId: session.user.id } }),
        prisma.day.count({ where: { userId: session.user.id, status: "completed" } }),
        prisma.completion.aggregate({ where: { userId: session.user.id }, _sum: { count: true } }),
      ]),
    ]);
  } catch {
    redirect("/dash");
  }

  if (!user || !user.stats) redirect("/dash");

  const levelInfo = getLevelInfo(user.stats.totalXp);

  // Título especial GLOBAL ativo (cosmético de reconhecimento — ex.: "Lenda")
  let specialTitle: {
    name: string;
    description: string | null;
    iconEmoji: string | null;
    color: string;
    glowColor: string;
    rarity: string;
  } | null = null;
  try {
    const ut = await prisma.userSpecialTitle.findFirst({
      where: {
        userId: session.user.id,
        revokedAt: null,
        communityId: null,
        title: { communityId: null },
      },
      orderBy: { assignedAt: "desc" },
      include: {
        title: {
          select: {
            name: true,
            description: true,
            iconEmoji: true,
            color: true,
            glowColor: true,
            rarity: true,
          },
        },
      },
    });
    specialTitle = ut?.title ?? null;
  } catch { /* não-crítico */ }

  const unlockedMap = new Map((userBadges ?? []).map(ub => [ub.badgeId, ub.unlockedAt]));

  const badges: BadgeWithStatus[] = BADGES.map(badge => ({
    ...badge,
    unlocked: unlockedMap.has(badge.id),
    unlockedAt: unlockedMap.get(badge.id) || null,
  }));

  const totalUnlocked = (userBadges ?? []).length;

  // Render cache (MP4 animado)
  let roomRenderUrl: string | null = null;
  if (userRoom?.characterId) {
    try {
      const renderCache = await prisma.roomCharacterRender.findUnique({
        where: { templateId_characterId: { templateId: userRoom.templateId, characterId: userRoom.characterId } },
        select: { status: true, outputUrl: true },
      });
      if (renderCache?.status === "completed") roomRenderUrl = renderCache.outputUrl;
    } catch { /* non-critical */ }
  }

  const td = (totalDays as number) ?? 0;
  const cd = (completedDays as number) ?? 0;
  const ha = habitsAgg as { _sum: { count: number | null } } | undefined;
  const profileStats = {
    totalDays: td,
    completedDays: cd,
    completionRate: td > 0 ? Math.round((cd / td) * 100) : 0,
    bestStreak: user.stats.bestStreak,
    totalHabitsCompleted: ha?._sum?.count ?? 0,
  };

  // Conquistas em destaque (3 mais raras desbloqueadas)
  const RARITY_RANK: Record<string, number> = { lendario: 4, epico: 3, raro: 2, comum: 1 };
  const featuredBadges = badges
    .filter(b => b.unlocked)
    .sort((a, b) => (RARITY_RANK[b.rarity] ?? 0) - (RARITY_RANK[a.rarity] ?? 0))
    .slice(0, 3);

  return (
    <div className="min-h-screen bg-surface-base pb-20">
      {/* Username prompt for existing users */}
      <ProfileUsernameGuard hasUsername={!!user.username} />

      {/* Hero Header */}
      <div className="relative bg-gradient-to-br from-neon-blue/15 via-primary-500/10 to-transparent border-b border-slate-700/60">
        <div className="max-w-4xl mx-auto px-6 py-12">
          <div className="space-y-6">
            {/* Título especial de reconhecimento (ex.: Nº 1 — "Lenda") */}
            {specialTitle && (
              <div
                className="rank-legend-card bg-surface-card/60 rounded-2xl p-4 flex items-center gap-4"
                style={{ boxShadow: `0 0 24px ${specialTitle.glowColor}33` }}
              >
                <div className="rank-legend-frame shrink-0">
                  <div
                    className="w-14 h-14 rounded-full flex items-center justify-center"
                    style={{ background: `radial-gradient(circle at 50% 35%, ${specialTitle.color}33, ${specialTitle.color}0d)` }}
                  >
                    <span className="text-3xl block">{specialTitle.iconEmoji || "💎"}</span>
                  </div>
                </div>
                <div className="min-w-0">
                  <p
                    className="text-[10px] font-extrabold uppercase tracking-[0.16em]"
                    style={{ color: specialTitle.color }}
                  >
                    Título exclusivo
                  </p>
                  <p className="rank-legend-name text-2xl font-extrabold leading-tight">
                    {specialTitle.name}
                  </p>
                  {specialTitle.description && (
                    <p className="text-xs text-zinc-400 mt-0.5 truncate">{specialTitle.description}</p>
                  )}
                </div>
              </div>
            )}

            <ProfileEditor
              initialName={user.name || t("fallbackUser")}
              initialImage={user.image || null}
              level={levelInfo.level}
              xpProgress={levelInfo.progressPercentage}
              levelTitle={levelInfo.title}
              username={user.username || undefined}
            />

            {/* Info extra */}
            <div className="text-center lg:text-left">
              {/* Badges rápidos */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 mb-6">
                <div className="px-3 py-1.5 rounded-full bg-yellow-500/20 border border-yellow-500/30">
                  <span className="text-sm font-bold text-yellow-400">{t("page.level", { level: levelInfo.level })}</span>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-purple-500/20 border border-purple-500/30">
                  <span className="text-sm font-bold text-purple-400">{t("page.xp", { xp: user.stats.totalXp })}</span>
                </div>
                <div className="px-3 py-1.5 rounded-full bg-blue-500/20 border border-blue-500/30">
                  <span className="text-sm font-bold text-blue-400">{t("page.coins", { coins: user.stats.totalCoins })}</span>
                </div>
                {user.stats.globalStreak > 0 && (
                  <div className="px-3 py-1.5 rounded-full bg-orange-500/20 border border-orange-500/30">
                    <span className="text-sm font-bold text-orange-400">🔥 {t("page.streakDays", { count: user.stats.globalStreak })}</span>
                  </div>
                )}
              </div>

              {/* XP Progress */}
              <div>
                <div className="flex items-center justify-between text-sm text-zinc-400 mb-2">
                  <span>{t("page.progressTo", { level: levelInfo.level + 1 })}</span>
                  <span className="font-mono">{levelInfo.xpProgress}/{levelInfo.xpNeeded} XP</span>
                </div>
                <div className="h-3 bg-zinc-200 dark:bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-neon-blue to-primary-500 rounded-full transition-all"
                    style={{ width: `${levelInfo.progressPercentage}%` }}
                  />
                </div>
              </div>

              {/* Membro desde */}
              <p className="text-xs text-zinc-500 mt-3">
                {t("page.memberSince", { date: new Date(user.createdAt).toLocaleDateString(intlLocale, { month: "long", year: "numeric" }) })}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-8">
        {/* Amigos */}
        <FriendsSection username={user.username || undefined} />

        {/* Quarto — Status Banner */}
        {userRoom && (() => {
          const roomConfig = ROOM_RARITY_CONFIG[userRoom.template.rarity as RoomRarity];
          const hasVideo = roomRenderUrl?.split("?")[0].endsWith(".mp4");
          return (
            <div className="mb-8">
              <Link
                href="/room"
                className={cn(
                  "block relative rounded-2xl overflow-hidden border-2 transition-all hover:scale-[1.005]",
                  roomConfig.colors.border,
                  roomConfig.colors.glow && `shadow-lg ${roomConfig.colors.glow}`
                )}
              >
                {/* Room media — 16:10 aspect ratio */}
                <div className="relative aspect-[16/10] bg-surface-elevated">
                  {hasVideo ? (
                    <video
                      src={roomRenderUrl!}
                      autoPlay
                      muted
                      loop
                      playsInline
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <img
                      src={roomRenderUrl || userRoom.template.previewUrl || userRoom.template.thumbnailUrl || ""}
                      alt={userRoom.template.name}
                      className="w-full h-full object-cover"
                    />
                  )}

                  {/* Gradient overlay */}
                  <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/80 to-transparent" />

                  {/* Room info overlay */}
                  <div className="absolute bottom-0 inset-x-0 p-4 flex items-end justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Castle className="w-5 h-5 text-white/80" />
                        <p className="text-lg font-bold text-white">{userRoom.template.name}</p>
                      </div>
                      {userRoom.character && (
                        <p className="text-sm text-white/70">
                          {t("page.roomCharacter", { name: userRoom.character.name })}
                        </p>
                      )}
                    </div>
                    <span className={cn(
                      "px-2.5 py-1 text-xs font-bold rounded-full border",
                      roomConfig.colors.badge
                    )}>
                      {roomConfig.label}
                    </span>
                  </div>
                </div>
              </Link>
            </div>
          );
        })()}

        {/* Ranking */}
        <Link
          href="/ranking"
          className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-primary-500/10 to-neon-blue/10 border border-primary-500/20 hover:border-primary-500/40 transition-colors mb-4"
        >
          <div className="flex items-center gap-3">
            <Trophy className="w-5 h-5 text-yellow-400" />
            <div>
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{t("page.rankingTitle")}</p>
              <p className="text-xs text-zinc-500">{t("page.rankingSubtitle")}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        {/* Mensagens */}
        <Link
          href="/messages"
          className="flex items-center justify-between p-4 rounded-xl bg-gradient-to-r from-primary-500/10 to-neon-blue/10 border border-primary-500/20 hover:border-primary-500/40 transition-colors mb-8"
        >
          <div className="flex items-center gap-3">
            <MessageCircle className="w-5 h-5 text-primary-400" />
            <div>
              <p className="text-sm font-bold text-zinc-800 dark:text-zinc-100">{t("page.messagesTitle")}</p>
              <p className="text-xs text-zinc-500">{t("page.messagesSubtitle")}</p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-500" />
        </Link>

        {/* Grid de Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Flame className="w-4 h-4 text-orange-400" />
              <span className="text-xs text-zinc-500">{t("page.statCurrentStreak")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{user.stats.globalStreak}</p>
            <p className="text-xs text-zinc-600">{t("page.statActiveDays")}</p>
          </div>

          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-green-400" />
              <span className="text-xs text-zinc-500">{t("page.statBestStreak")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{profileStats.bestStreak}</p>
            <p className="text-xs text-zinc-600">{t("page.statConsecutiveDays")}</p>
          </div>

          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Star className="w-4 h-4 text-yellow-400" />
              <span className="text-xs text-zinc-500">{t("page.statPerfectDays")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{user.stats.perfectStreak}</p>
            <p className="text-xs text-zinc-600">{t("page.statCurrentSequence")}</p>
          </div>

          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Shield className="w-4 h-4 text-cyan-400" />
              <span className="text-xs text-zinc-500">{t("page.statShields")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{user.stats.streakShields}</p>
            <p className="text-xs text-zinc-600">{t("page.statAvailable")}</p>
          </div>

          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Calendar className="w-4 h-4 text-blue-400" />
              <span className="text-xs text-zinc-500">{t("page.statActiveDaysTitle")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{profileStats.completedDays}</p>
            <p className="text-xs text-zinc-600">{t("page.statActiveDaysOf", { total: profileStats.totalDays })}</p>
          </div>

          <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <Star className="w-4 h-4 text-purple-400" />
              <span className="text-xs text-zinc-500">{t("page.statHabits")}</span>
            </div>
            <p className="text-2xl font-bold text-zinc-800 dark:text-zinc-100">{profileStats.totalHabitsCompleted}</p>
            <p className="text-xs text-zinc-600">{t("page.statCompleted")}</p>
          </div>
        </div>

        {/* Conquistas em destaque */}
        {featuredBadges.length > 0 && (
          <div className="mb-8">
            <h3 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider mb-3">
              {t("page.featuredBadges")}
            </h3>
            <div className="flex gap-3">
              {featuredBadges.map(badge => {
                const rarityConfig = BADGE_RARITY_CONFIG[badge.rarity as BadgeRarity];
                return (
                  <div
                    key={badge.id}
                    className={cn(
                      "flex-1 rounded-xl border-2 p-4 text-center",
                      badge.rarity === "comum" && "border-zinc-500/40 bg-zinc-500/10",
                      badge.rarity === "raro" && "border-blue-400/60 bg-blue-500/10 shadow-md shadow-blue-500/10",
                      badge.rarity === "epico" && "border-purple-400/60 bg-purple-500/10 shadow-md shadow-purple-500/10",
                      badge.rarity === "lendario" && "border-yellow-400/60 bg-yellow-500/10 shadow-md shadow-yellow-500/10",
                    )}
                  >
                    <span className="text-3xl block mb-1">{badge.icon}</span>
                    <p className="text-xs font-medium text-zinc-200 truncate">{badge.name}</p>
                    <p className={cn(
                      "text-[10px] font-medium mt-0.5",
                      badge.rarity === "comum" && "text-zinc-400",
                      badge.rarity === "raro" && "text-blue-400",
                      badge.rarity === "epico" && "text-purple-400",
                      badge.rarity === "lendario" && "text-yellow-400",
                    )}>
                      {rarityConfig?.label ?? badge.rarity}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Conquistas */}
        <BadgeGrid badges={badges} totalUnlocked={totalUnlocked} />
      </div>
    </div>
  );
}
