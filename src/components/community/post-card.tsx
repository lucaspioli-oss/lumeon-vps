"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Heart, MessageCircle, Pin, MoreHorizontal, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SpecialTitleData } from "./user-badge-name";

export interface PostCardData {
  id: string;
  content: string;
  imageUrl?: string | null;
  likeCount: number;
  commentCount: number;
  pinned: boolean;
  createdAt: string | Date;
  likedByMe: boolean;
  authorRank: number;
  authorRankName: string;
  authorSpecialTitle?: SpecialTitleData | null;
  author: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
  topComments?: {
    id: string;
    content: string;
    createdAt: string | Date;
    author: {
      id: string;
      name: string | null;
      username: string | null;
      image: string | null;
    };
  }[];
  community: {
    id: string;
    slug: string;
    name: string;
    iconEmoji: string | null;
    themeColor: string;
    glowColor: string;
  };
}

interface Props {
  post: PostCardData;
  /** Esconde o badge da comunidade (quando já tá dentro dela) */
  hideCommunityBadge?: boolean;
  /** Callback após like (otimistic já feito internamente) */
  onLikeChange?: (postId: string, liked: boolean, count: number) => void;
  /** Click no post abre detalhe */
  detailHref?: string;
  /** Não envolve em link quando true (usado dentro de página de detalhe) */
  asStatic?: boolean;
  className?: string;
}

export function PostCard({
  post,
  hideCommunityBadge,
  onLikeChange,
  detailHref,
  asStatic,
  className,
}: Props) {
  const t = useTranslations("community");
  const [liked, setLiked] = useState(post.likedByMe);
  const [count, setCount] = useState(post.likeCount);
  const [busy, setBusy] = useState(false);
  const [showSparkles, setShowSparkles] = useState(false);

  const href = detailHref ?? `/comunidade/${post.community.slug}/post/${post.id}`;
  const rank5 = post.authorRank >= 5;
  const title = post.authorSpecialTitle;

  async function toggleLike(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    setBusy(true);
    const wasLiked = liked;
    const newLiked = !wasLiked;
    const newCount = newLiked ? count + 1 : count - 1;

    setLiked(newLiked);
    setCount(newCount);
    if (newLiked) {
      setShowSparkles(true);
      setTimeout(() => setShowSparkles(false), 700);
    }

    try {
      const res = await fetch(`/api/communities/posts/${post.id}/like`, {
        method: "POST",
      });
      if (!res.ok) {
        setLiked(wasLiked);
        setCount(count);
      } else {
        onLikeChange?.(post.id, newLiked, newCount);
      }
    } catch {
      setLiked(wasLiked);
      setCount(count);
    } finally {
      setBusy(false);
    }
  }

  const Wrapper = asStatic ? "div" : Link;
  const wrapperProps = asStatic ? {} : { href };

  return (
    <Wrapper
      {...(wrapperProps as { href: string })}
      className={cn(
        "group relative block bg-surface-card rounded-2xl border border-slate-800/80 overflow-hidden transition-all",
        !asStatic && "hover:border-slate-700 hover:shadow-xl cursor-pointer",
        className,
      )}
      style={
        post.pinned
          ? {
              borderColor: `${post.community.themeColor}50`,
              boxShadow: `0 0 0 1px ${post.community.themeColor}30, 0 0 24px ${post.community.themeColor}15`,
            }
          : undefined
      }
    >
      {/* Hover glow line — top */}
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-0 group-hover:opacity-100 transition-opacity"
        style={{
          background: `linear-gradient(90deg, transparent, ${post.community.themeColor}, transparent)`,
        }}
      />

      {post.pinned && (
        <div
          className="absolute top-3 right-3 z-10 flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider"
          style={{
            background: `${post.community.themeColor}25`,
            color: post.community.themeColor,
            border: `1px solid ${post.community.themeColor}50`,
          }}
        >
          <Pin className="w-2.5 h-2.5" />
          {t("postCard.pinned")}
        </div>
      )}

      <div className="p-5">
        {/* Header: autor + comunidade + tempo */}
        <div className="flex items-start gap-3 mb-3">
          {/* Avatar */}
          <Link
            href={post.author.username ? `/u/${post.author.username}` : "#"}
            onClick={(e) => e.stopPropagation()}
            className="shrink-0 relative"
          >
            <div
              className={cn(
                "w-11 h-11 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated relative",
                rank5 && "community-rank5-border",
              )}
              style={
                !rank5
                  ? {
                      border: `2px solid ${post.community.themeColor}`,
                      boxShadow: `0 0 10px ${post.community.themeColor}40`,
                    }
                  : undefined
              }
            >
              {post.author.image ? (
                <Image
                  src={post.author.image}
                  alt=""
                  width={44}
                  height={44}
                  className="object-cover w-full h-full"
                  unoptimized
                />
              ) : (
                <span className="text-sm font-bold text-white">
                  {(post.author.name ?? post.author.username ?? "?")[0]?.toUpperCase()}
                </span>
              )}
            </div>
          </Link>

          {/* Nome + meta */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Link
                href={post.author.username ? `/u/${post.author.username}` : "#"}
                onClick={(e) => e.stopPropagation()}
                className={cn(
                  "font-bold text-sm truncate hover:underline",
                  rank5 ? "community-name-shimmer" : "text-zinc-100",
                )}
                style={
                  !rank5 && post.authorRank >= 3
                    ? { color: post.community.themeColor }
                    : undefined
                }
              >
                {post.author.name ?? post.author.username ?? t("postCard.anonymous")}
              </Link>

              {title && (
                <span
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap"
                  style={{
                    background: `${title.color}20`,
                    color: title.color,
                    border: `1px solid ${title.color}50`,
                    textShadow: `0 0 8px ${title.glowColor}80`,
                  }}
                >
                  {title.iconEmoji && <span>{title.iconEmoji}</span>}
                  {title.name}
                </span>
              )}

              <span className="text-xs text-zinc-500">·</span>
              <span className="text-xs text-zinc-500" title={post.authorRankName}>
                R{post.authorRank}
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-xs text-zinc-500 mt-0.5">
              {!hideCommunityBadge && (
                <>
                  <Link
                    href={`/comunidade/${post.community.slug}`}
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 hover:text-zinc-300 transition-colors"
                    style={{ color: post.community.themeColor }}
                  >
                    {post.community.iconEmoji && <span>{post.community.iconEmoji}</span>}
                    <span className="font-semibold">{post.community.name}</span>
                  </Link>
                  <span>·</span>
                </>
              )}
              <span>{formatRelative(post.createdAt)}</span>
            </div>
          </div>

          {/* Menu (only show on hover for cleanliness) */}
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
            className="shrink-0 p-1.5 rounded-lg opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-zinc-300 hover:bg-slate-800/50 transition-all"
            aria-label={t("postCard.moreOptions")}
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <p className="text-[15px] text-zinc-200 leading-relaxed whitespace-pre-wrap break-words mb-4">
          {post.content.length > 360
            ? post.content.slice(0, 360).trimEnd() + "..."
            : post.content}
        </p>

        {/* Footer: actions */}
        <div className="flex items-center gap-1 pt-3 border-t border-slate-800/60">
          <button
            onClick={toggleLike}
            disabled={busy}
            className={cn(
              "relative inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all",
              "hover:bg-rose-500/10",
              liked ? "text-rose-400" : "text-zinc-400 hover:text-rose-400",
            )}
          >
            <Heart
              className={cn(
                "w-4 h-4 transition-transform",
                liked && "fill-current scale-110",
              )}
            />
            <span className="tabular-nums">{count}</span>
            {showSparkles && (
              <>
                <Sparkles
                  className="absolute -top-1 -right-1 w-3 h-3 text-rose-300 community-sparkle"
                />
                <Sparkles
                  className="absolute -bottom-1 left-2 w-2 h-2 text-rose-400 community-sparkle"
                  style={{ animationDelay: "0.1s" }}
                />
              </>
            )}
          </button>

          <Link
            href={href}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-zinc-400 hover:text-cyan-400 hover:bg-cyan-500/10 transition-all"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="tabular-nums">{post.commentCount}</span>
          </Link>
        </div>

        {/* Preview de comentários */}
        {post.topComments && post.topComments.length > 0 && (
          <div className="mt-3 pt-3 border-t border-slate-800/60 space-y-2.5">
            {post.commentCount > post.topComments.length && (
              <Link
                href={href}
                onClick={(e) => e.stopPropagation()}
                className="block text-xs font-semibold text-zinc-500 hover:text-zinc-300 transition-colors"
              >
                {t("postCard.seeAllComments", { count: post.commentCount })}
              </Link>
            )}
            {post.topComments.map((c) => (
              <div key={c.id} className="flex items-start gap-2">
                <Link
                  href={c.author.username ? `/u/${c.author.username}` : "#"}
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0"
                >
                  <div className="w-6 h-6 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated border border-slate-700">
                    {c.author.image ? (
                      <Image
                        src={c.author.image}
                        alt=""
                        width={24}
                        height={24}
                        className="object-cover w-full h-full"
                        unoptimized
                      />
                    ) : (
                      <span className="text-[9px] font-bold text-white">
                        {(c.author.name ?? c.author.username ?? "?")[0]?.toUpperCase()}
                      </span>
                    )}
                  </div>
                </Link>
                <p className="text-xs text-zinc-400 leading-snug line-clamp-2 min-w-0 flex-1">
                  <Link
                    href={c.author.username ? `/u/${c.author.username}` : "#"}
                    onClick={(e) => e.stopPropagation()}
                    className="font-semibold text-zinc-300 hover:underline mr-1.5"
                  >
                    {c.author.name ?? c.author.username ?? t("postCard.anonymous")}
                  </Link>
                  {c.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </Wrapper>
  );
}

function formatRelative(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const diff = Date.now() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "agora";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `${weeks}sem`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mes`;
  const years = Math.floor(days / 365);
  return `${years}a`;
}
