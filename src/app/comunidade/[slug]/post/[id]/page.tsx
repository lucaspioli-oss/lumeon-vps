import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  isUserBannedFromCommunity,
  resolveRankName,
} from "@/lib/community";
import { PostCard, type PostCardData } from "@/components/community/post-card";
import { CommentThread } from "@/components/community/comment-thread";
import { ChevronLeft } from "lucide-react";

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

export const dynamic = "force-dynamic";

export default async function CommunityPostDetailPage({ params }: PageProps) {
  const session = await auth();
  const { slug, id } = await params;
  if (!session?.user?.id) {
    redirect(`/login?next=/comunidade/${slug}/post/${id}`);
  }
  const userId = session.user.id;

  const post = await prisma.communityPost.findUnique({
    where: { id },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          username: true,
          image: true,
        },
      },
      community: {
        select: {
          id: true,
          slug: true,
          name: true,
          iconEmoji: true,
          themeColor: true,
          glowColor: true,
          rankConfig: true,
          status: true,
        },
      },
    },
  });

  if (!post || post.deletedAt) notFound();
  if (post.community.slug !== slug) notFound();
  if (post.community.status !== "APPROVED") notFound();

  const [localBan, membership, myLike, authorMembership, authorTitle] = await Promise.all([
    isUserBannedFromCommunity(userId, post.community.id),
    prisma.communityMember.findUnique({
      where: { communityId_userId: { communityId: post.community.id, userId } },
      select: { role: true },
    }),
    prisma.communityLike.findUnique({
      where: {
        userId_postId: { userId, postId: post.id },
      },
    }).catch(() => null),
    prisma.communityMember.findUnique({
      where: {
        communityId_userId: {
          communityId: post.community.id,
          userId: post.author.id,
        },
      },
      select: { currentRank: true },
    }),
    prisma.userSpecialTitle.findFirst({
      where: {
        userId: post.author.id,
        revokedAt: null,
        OR: [
          { communityId: post.community.id },
          { communityId: null },
        ],
      },
      orderBy: { assignedAt: "desc" },
      include: {
        title: {
          select: {
            id: true,
            name: true,
            iconEmoji: true,
            color: true,
            glowColor: true,
            animationType: true,
            rarity: true,
          },
        },
      },
    }),
  ]);

  const authorRank = authorMembership?.currentRank ?? 1;
  const canPost = !!membership && !localBan;

  const postData: PostCardData = {
    id: post.id,
    content: post.content,
    imageUrl: post.imageUrl,
    likeCount: post.likeCount,
    commentCount: post.commentCount,
    pinned: post.pinned,
    createdAt: post.createdAt.toISOString(),
    likedByMe: !!myLike,
    authorRank,
    authorRankName: resolveRankName(post.community.rankConfig, authorRank),
    authorSpecialTitle: authorTitle?.title ?? null,
    author: post.author,
    community: {
      id: post.community.id,
      slug: post.community.slug,
      name: post.community.name,
      iconEmoji: post.community.iconEmoji,
      themeColor: post.community.themeColor,
      glowColor: post.community.glowColor,
    },
  };

  return (
    <div className="max-w-3xl mx-auto px-4 lg:px-8 py-6 lg:py-8 space-y-5">
      {/* Back */}
      <Link
        href={`/comunidade/${post.community.slug}`}
        className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-200 transition-colors"
      >
        <ChevronLeft className="w-4 h-4" />
        <span style={{ color: post.community.themeColor }} className="font-semibold">
          {post.community.iconEmoji} {post.community.name}
        </span>
      </Link>

      {/* Post static (no link wrap) */}
      <PostCard post={postData} hideCommunityBadge asStatic />

      {/* Divider */}
      <div className="border-t border-slate-800/60" />

      {/* Comments */}
      <CommentThread
        postId={post.id}
        themeColor={post.community.themeColor}
        glowColor={post.community.glowColor}
        canPost={canPost}
      />
    </div>
  );
}
