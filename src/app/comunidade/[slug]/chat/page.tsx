import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isUserBannedFromCommunity, resolveRankName } from "@/lib/community";
import { CommunityHeader } from "@/components/community/community-header";
import { CommunityChat } from "@/components/community/community-chat";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export const dynamic = "force-dynamic";

export default async function CommunityChatPage({ params }: PageProps) {
  const session = await auth();
  const { slug } = await params;
  if (!session?.user?.id) {
    redirect(`/login?next=/comunidade/${slug}/chat`);
  }
  const userId = session.user.id;

  const community = await prisma.community.findUnique({
    where: { slug },
    include: {
      parent: { select: { slug: true, name: true, iconEmoji: true } },
    },
  });
  if (!community) notFound();
  if (community.status !== "APPROVED" && community.createdById !== userId) {
    notFound();
  }

  const [localBan, membership, currentUser] = await Promise.all([
    isUserBannedFromCommunity(userId, community.id),
    prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: community.id, userId } },
      select: { role: true, reputationPoints: true, currentRank: true },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, username: true, image: true },
    }),
  ]);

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
        activeTab="chat"
      />

      <div className="max-w-3xl mx-auto px-4 lg:px-8 mt-6">
        <CommunityChat
          communityId={community.id}
          slug={community.slug}
          themeColor={community.themeColor}
          glowColor={community.glowColor}
          canPost={canPost}
          currentUser={
            currentUser ?? { id: userId, name: null, username: null, image: null }
          }
        />
      </div>
    </div>
  );
}
