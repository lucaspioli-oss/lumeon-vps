"use client";

import { useState, useEffect, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Heart, MessageCircle, Send, LogIn, LogOut, ShieldAlert, Sparkles, MoreHorizontal, Pin, Trash2, PinOff } from "lucide-react";
import { UserBadgeName } from "./user-badge-name";
import { CommunityPostComments } from "./community-post-comments";
import { resolveRankName, resolveRankConfig } from "@/lib/community-rank-utils";
import { cn } from "@/lib/utils";

interface SpecialTitle {
  id: string;
  name: string;
  iconEmoji: string | null;
  color: string;
  glowColor: string;
  animationType: "NONE" | "PULSE" | "SHIMMER" | "HOLOGRAPHIC" | "FIRE" | "ICE" | "ELECTRIC";
  rarity: "SPECIAL" | "RARE" | "EPIC" | "LEGENDARY";
}

interface Post {
  id: string;
  content: string;
  imageUrl: string | null;
  likeCount: number;
  commentCount: number;
  pinned: boolean;
  createdAt: string;
  author: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
  likedByMe: boolean;
  authorRank: number;
  authorRankName: string;
  authorSpecialTitle: SpecialTitle | null;
}

interface Membership {
  role: string;
  reputationPoints: number;
  currentRank: number;
  joinedAt: Date;
}

interface CommunityData {
  id: string;
  slug: string;
  themeColor: string;
  glowColor: string;
  memberCount: number;
  postCount: number;
  rankConfig: unknown;
}

interface Props {
  community: CommunityData;
  initialMembership: Membership | null;
  isLocallyBanned: boolean;
  viewerUserId: string;
  viewerIsAdmin: boolean;
}

export function CommunityDetailClient({
  community,
  initialMembership,
  isLocallyBanned,
  viewerUserId,
  viewerIsAdmin,
}: Props) {
  const t = useTranslations("community.detailClient");
  const tRel = useTranslations("community.relativeTime");
  const intlLocale = useIntlLocale();
  const viewerIsMod =
    viewerIsAdmin ||
    initialMembership?.role === "OWNER" ||
    initialMembership?.role === "MODERATOR";
  const [membership, setMembership] = useState<Membership | null>(initialMembership);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [joining, setJoining] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());

  const fetchPosts = useCallback(async (cursor?: string) => {
    const url = new URL(`/api/communities/${community.slug}/posts`, window.location.origin);
    if (cursor) url.searchParams.set("cursor", cursor);
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    return res.json() as Promise<{ posts: Post[]; nextCursor: string | null }>;
  }, [community.slug]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPosts().then((data) => {
      if (cancelled || !data) return;
      setPosts(data.posts);
      setNextCursor(data.nextCursor);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPosts]);

  async function handleJoin() {
    setJoining(true);
    try {
      const res = await fetch(`/api/communities/${community.slug}/membership`, {
        method: "POST",
      });
      if (res.ok) {
        setMembership({
          role: "MEMBER",
          reputationPoints: 0,
          currentRank: 1,
          joinedAt: new Date(),
        });
      }
    } finally {
      setJoining(false);
    }
  }

  async function handleLeave() {
    if (!confirm(t("confirmLeave"))) return;
    setJoining(true);
    try {
      const res = await fetch(`/api/communities/${community.slug}/membership`, {
        method: "DELETE",
      });
      if (res.ok) setMembership(null);
    } finally {
      setJoining(false);
    }
  }

  async function handleSubmit() {
    const content = composing.trim();
    if (!content || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/communities/${community.slug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (res.ok) {
        setComposing("");
        // Refetch primeira página
        const data = await fetchPosts();
        if (data) {
          setPosts(data.posts);
          setNextCursor(data.nextCursor);
        }
      } else {
        const err = await res.json();
        alert(err.error ?? t("postError"));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLike(postId: string) {
    // Optimistic update
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? {
              ...p,
              likedByMe: !p.likedByMe,
              likeCount: p.likedByMe ? p.likeCount - 1 : p.likeCount + 1,
            }
          : p,
      ),
    );
    try {
      const res = await fetch(`/api/communities/posts/${postId}/like`, {
        method: "POST",
      });
      if (!res.ok) {
        // Revert
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId
              ? {
                  ...p,
                  likedByMe: !p.likedByMe,
                  likeCount: p.likedByMe ? p.likeCount - 1 : p.likeCount + 1,
                }
              : p,
          ),
        );
      }
    } catch {
      // Revert on network error
    }
  }

  async function handlePin(postId: string, currentlyPinned: boolean) {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, pinned: !currentlyPinned } : p)),
    );
    try {
      const res = await fetch(`/api/communities/posts/${postId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: !currentlyPinned }),
      });
      if (!res.ok) {
        // revert
        setPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, pinned: currentlyPinned } : p,
          ),
        );
        const e = await res.json();
        alert(e.error ?? t("genericError"));
      } else {
        // Refetch to get correct order (pinned go to top)
        const data = await fetchPosts();
        if (data) {
          setPosts(data.posts);
          setNextCursor(data.nextCursor);
        }
      }
    } catch {
      // revert on error
    }
  }

  async function handleDelete(postId: string) {
    if (!confirm(t("confirmDelete"))) return;
    try {
      const res = await fetch(`/api/communities/posts/${postId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== postId));
      } else {
        const e = await res.json();
        alert(e.error ?? t("genericError"));
      }
    } catch {
      // ignore
    }
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const data = await fetchPosts(nextCursor);
    if (data) {
      setPosts((prev) => [...prev, ...data.posts]);
      setNextCursor(data.nextCursor);
    }
    setLoadingMore(false);
  }

  if (isLocallyBanned) {
    return (
      <div className="rounded-2xl bg-surface-card border border-rose-500/40 p-6 text-center">
        <ShieldAlert className="w-12 h-12 mx-auto mb-3 text-rose-500" />
        <p className="text-zinc-300 font-semibold mb-1">{t("bannedTitle")}</p>
        <p className="text-sm text-zinc-500">
          {t("bannedBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* CTA: entrar / criar post */}
      {!membership ? (
        <div
          className="rounded-2xl border p-6 text-center"
          style={{
            background: `linear-gradient(135deg, ${community.themeColor}10, ${community.glowColor}10)`,
            borderColor: `${community.themeColor}40`,
          }}
        >
          <Sparkles
            className="w-10 h-10 mx-auto mb-3"
            style={{ color: community.themeColor }}
          />
          <p className="text-zinc-200 font-semibold mb-1">
            {t("joinTitle")}
          </p>
          <p className="text-sm text-zinc-500 mb-4">
            {t("joinBody")}
          </p>
          <button
            type="button"
            onClick={handleJoin}
            disabled={joining}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white shadow-lg disabled:opacity-50 transition-transform hover:scale-105"
            style={{
              background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
              boxShadow: `0 0 20px ${community.glowColor}60`,
            }}
          >
            <LogIn className="w-4 h-4" />
            {joining ? t("joining") : t("join")}
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-surface-card border border-slate-700/60 p-4">
          <textarea
            value={composing}
            onChange={(e) => setComposing(e.target.value)}
            placeholder={t("composerPlaceholder")}
            rows={3}
            maxLength={4000}
            className="w-full bg-transparent text-zinc-100 placeholder:text-zinc-500 text-sm focus:outline-none resize-none"
          />
          <div className="flex items-center justify-between mt-2 pt-3 border-t border-slate-700/60">
            <span className="text-xs text-zinc-500">
              {composing.length}/4000
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleLeave}
                disabled={joining || membership.role === "OWNER"}
                title={membership.role === "OWNER" ? t("ownerCantLeave") : t("leaveTitle")}
                className="text-xs text-zinc-500 hover:text-rose-400 disabled:opacity-30 transition-colors inline-flex items-center gap-1"
              >
                <LogOut className="w-3 h-3" />
                {t("leave")}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || !composing.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg font-semibold text-sm text-white disabled:opacity-50 transition-transform hover:scale-105"
                style={{
                  background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
                }}
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? t("posting") : t("post")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Feed */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="rounded-2xl bg-surface-card border border-slate-700/60 p-5 animate-pulse"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-full bg-slate-700/50" />
                <div className="flex-1 space-y-2">
                  <div className="w-1/3 h-4 bg-slate-700/50 rounded" />
                  <div className="w-1/4 h-3 bg-slate-700/50 rounded" />
                </div>
              </div>
              <div className="space-y-2">
                <div className="w-full h-4 bg-slate-700/50 rounded" />
                <div className="w-2/3 h-4 bg-slate-700/50 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl bg-surface-card border border-slate-700/60 p-12 text-center">
          <MessageCircle className="w-12 h-12 mx-auto mb-4 text-zinc-700" />
          <p className="text-zinc-400 mb-1">{t("emptyTitle")}</p>
          <p className="text-sm text-zinc-500">
            {membership ? t("emptyBodyMember") : t("emptyBodyReadOnly")}
          </p>
        </div>
      ) : (
        <>
          {posts.map((post) => {
            const rankCfg = resolveRankConfig(community.rankConfig, post.authorRank);
            return (
              <article
                key={post.id}
                className="rounded-2xl bg-surface-card border border-slate-700/60 p-5 hover:border-slate-600 transition-colors"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <UserBadgeName
                    user={post.author}
                    rank={post.authorRank}
                    rankName={post.authorRankName}
                    rankColor={rankCfg?.color ?? community.themeColor}
                    specialTitle={post.authorSpecialTitle}
                    size="md"
                    linkToProfile
                  />
                  <div className="flex items-center gap-1 shrink-0">
                    <time className="text-xs text-zinc-500 whitespace-nowrap mt-1">
                      {formatRelative(post.createdAt, tRel, intlLocale)}
                    </time>
                    <PostMenu
                      isAuthor={post.author.id === viewerUserId}
                      isMod={viewerIsMod}
                      pinned={post.pinned}
                      onPin={() => handlePin(post.id, post.pinned)}
                      onDelete={() => handleDelete(post.id)}
                      t={t}
                    />
                  </div>
                </div>

                {post.pinned && (
                  <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold mb-2">
                    📌 {t("pinned")}
                  </div>
                )}

                <div className="text-sm text-zinc-200 whitespace-pre-wrap leading-relaxed mb-4">
                  {post.content}
                </div>

                {post.imageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={post.imageUrl}
                    alt=""
                    className="rounded-xl mb-4 max-h-96 w-full object-cover"
                  />
                )}

                <div className="flex items-center gap-4 text-sm">
                  <button
                    type="button"
                    onClick={() => handleLike(post.id)}
                    disabled={!membership}
                    className={cn(
                      "inline-flex items-center gap-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                      post.likedByMe
                        ? "text-rose-400"
                        : "text-zinc-500 hover:text-rose-400",
                    )}
                  >
                    <Heart
                      className={cn("w-4 h-4 transition-transform", post.likedByMe && "fill-current scale-110")}
                    />
                    <span className="text-xs font-semibold tabular-nums">{post.likeCount}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpandedComments((prev) => {
                        const next = new Set(prev);
                        if (next.has(post.id)) next.delete(post.id);
                        else next.add(post.id);
                        return next;
                      });
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 transition-colors",
                      expandedComments.has(post.id)
                        ? "text-primary-300"
                        : "text-zinc-500 hover:text-zinc-300",
                    )}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span className="text-xs font-semibold tabular-nums">{post.commentCount}</span>
                  </button>
                </div>

                {expandedComments.has(post.id) && (
                  <CommunityPostComments
                    postId={post.id}
                    themeColor={community.themeColor}
                    rankConfig={community.rankConfig}
                    canPost={!!membership}
                    onCountChange={(delta) => {
                      setPosts((prev) =>
                        prev.map((p) =>
                          p.id === post.id
                            ? { ...p, commentCount: p.commentCount + delta }
                            : p,
                        ),
                      );
                    }}
                  />
                )}
              </article>
            );
          })}

          {nextCursor && (
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={loadMore}
                disabled={loadingMore}
                className="px-4 py-2 rounded-xl bg-surface-card border border-slate-700/60 text-sm text-zinc-300 hover:border-slate-600 disabled:opacity-50"
              >
                {loadingMore ? t("loading") : t("loadMore")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function formatRelative(iso: string, tRel: (key: string, values?: Record<string, unknown>) => string, intlLocale: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return tRel("now");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return tRel("minutes", { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tRel("hours", { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return tRel("days", { count: days });
  return date.toLocaleDateString(intlLocale, { day: "2-digit", month: "short" });
}

function PostMenu({
  isAuthor,
  isMod,
  pinned,
  onPin,
  onDelete,
  t,
}: {
  isAuthor: boolean;
  isMod: boolean;
  pinned: boolean;
  onPin: () => void;
  onDelete: () => void;
  t: (key: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const canDelete = isAuthor || isMod;
  const canPin = isMod;

  if (!canDelete && !canPin) return null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        aria-label={t("options")}
        className="p-1 rounded text-zinc-500 hover:text-zinc-300 hover:bg-white/5"
      >
        <MoreHorizontal className="w-4 h-4" />
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 z-20 min-w-[140px] rounded-lg bg-surface-elevated border border-slate-700 shadow-xl py-1"
          onMouseDown={(e) => e.preventDefault()}
        >
          {canPin && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onPin();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-zinc-200 hover:bg-white/5"
            >
              {pinned ? (
                <>
                  <PinOff className="w-3.5 h-3.5" />
                  {t("unpin")}
                </>
              ) : (
                <>
                  <Pin className="w-3.5 h-3.5" />
                  {t("pin")}
                </>
              )}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
              className="w-full flex items-center gap-2 px-3 py-1.5 text-sm text-rose-400 hover:bg-rose-500/10"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t("remove")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
