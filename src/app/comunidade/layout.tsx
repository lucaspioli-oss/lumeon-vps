import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isUserGloballyBanned, resolveRankName } from "@/lib/community";
import { CommDiscordSidebar } from "@/components/community/comm-discord-sidebar";
import { ComposerProvider } from "@/components/community/composer-provider";
import { FloatingPostButton } from "@/components/community/floating-post-button";
import { ShieldAlert } from "lucide-react";

export default async function ComunidadeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login?next=/comunidade");

  const userId = session.user.id;

  if (await isUserGloballyBanned(userId)) {
    const t = await getTranslations("community");
    return (
      <div className="min-h-screen bg-surface-base flex items-center justify-center px-6 pb-20">
        <div className="max-w-md text-center">
          <ShieldAlert className="w-16 h-16 mx-auto mb-4 text-rose-500" />
          <h1 className="text-2xl font-bold text-zinc-100 mb-2">{t("banned.title")}</h1>
          <p className="text-zinc-400">
            {t("banned.body")}
          </p>
        </div>
      </div>
    );
  }

  // Fetch user's memberships server-side pra render inicial sem flicker
  const memberships = await prisma.communityMember.findMany({
    where: { userId },
    orderBy: { joinedAt: "asc" },
    include: {
      community: {
        select: {
          id: true,
          slug: true,
          name: true,
          iconEmoji: true,
          themeColor: true,
          glowColor: true,
          type: true,
          memberCount: true,
          postCount: true,
          rankConfig: true,
        },
      },
    },
  });

  const myCommunities = memberships.map((m) => ({
    id: m.community.id,
    slug: m.community.slug,
    name: m.community.name,
    iconEmoji: m.community.iconEmoji,
    themeColor: m.community.themeColor,
    glowColor: m.community.glowColor,
    type: m.community.type,
    memberCount: m.community.memberCount,
    postCount: m.community.postCount,
    myRank: m.currentRank,
    myRankName: resolveRankName(m.community.rankConfig, m.currentRank),
  }));

  const hasCommunities = myCommunities.length > 0;

  return (
    <ComposerProvider>
      <div className="min-h-screen bg-surface-base">
        <div className="flex lg:flex-row max-lg:flex-col">
          <CommDiscordSidebar initialCommunities={myCommunities} />
          <div className="flex-1 min-w-0 max-lg:pb-[68px]">
            {children}
          </div>
        </div>
        {hasCommunities && <FloatingPostButton />}
      </div>
    </ComposerProvider>
  );
}
