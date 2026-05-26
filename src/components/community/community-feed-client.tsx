"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Loader2, Send, Sparkles, MessageCircle, LogIn } from "lucide-react";
import Link from "next/link";
import { PostCard, type PostCardData } from "./post-card";
import { cn } from "@/lib/utils";

interface CommunityRef {
  id: string;
  slug: string;
  name: string;
  iconEmoji: string | null;
  themeColor: string;
  glowColor: string;
}

interface Props {
  community: CommunityRef;
  rankConfig: unknown;
  canPost: boolean;
  isMember: boolean;
  isLocallyBanned: boolean;
  initialSort?: "hot" | "trending";
}

export function CommunityFeedClient({
  community,
  rankConfig,
  canPost,
  isMember,
  isLocallyBanned,
  initialSort = "hot",
}: Props) {
  const t = useTranslations("community");
  const [sort] = useState(initialSort);
  const [posts, setPosts] = useState<PostCardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [composing, setComposing] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [focused, setFocused] = useState(false);

  const fetchPosts = useCallback(async (cursorParam?: string) => {
    const url = new URL(
      `/api/communities/${community.slug}/posts`,
      window.location.origin,
    );
    if (cursorParam) url.searchParams.set("cursor", cursorParam);
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    const data = (await res.json()) as {
      posts: Array<Omit<PostCardData, "community"> & { authorRank: number; authorRankName: string }>;
      nextCursor: string | null;
    };
    return {
      posts: data.posts.map((p) => ({ ...p, community })),
      nextCursor: data.nextCursor,
    };
  }, [community.slug, community]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPosts().then((data) => {
      if (cancelled || !data) return;
      setPosts(data.posts);
      setCursor(data.nextCursor);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchPosts, sort]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const data = await fetchPosts(cursor);
    if (data) {
      setPosts((p) => [...p, ...data.posts]);
      setCursor(data.nextCursor);
    }
    setLoadingMore(false);
  }

  async function submitPost() {
    const content = composing.trim();
    if (!content || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/communities/${community.slug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error ?? t("communityFeed.postError"));
        return;
      }
      setComposing("");
      setFocused(false);
      // Refetch primeira página
      const data = await fetchPosts();
      if (data) {
        setPosts(data.posts);
        setCursor(data.nextCursor);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Composer */}
      {canPost ? (
        <div
          className={cn(
            "bg-surface-card border rounded-2xl transition-all overflow-hidden",
            focused ? "border-slate-700" : "border-slate-800/60",
          )}
          style={focused ? { boxShadow: `0 0 0 2px ${community.themeColor}30` } : undefined}
        >
          <textarea
            value={composing}
            onChange={(e) => setComposing(e.target.value)}
            onFocus={() => setFocused(true)}
            placeholder={t("communityFeed.composerPlaceholder", { name: community.name })}
            maxLength={4000}
            rows={focused ? 4 : 2}
            className="w-full px-5 py-4 bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none text-[15px] leading-relaxed transition-all"
          />
          {focused && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800/60 bg-slate-900/30">
              <div className="text-xs text-zinc-500 tabular-nums">
                {composing.length}/4000
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setComposing("");
                    setFocused(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  {t("communityFeed.cancel")}
                </button>
                <button
                  onClick={submitPost}
                  disabled={submitting || !composing.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50"
                  style={{
                    background: `linear-gradient(135deg, ${community.themeColor}, ${community.glowColor})`,
                    boxShadow: `0 0 12px ${community.themeColor}40`,
                  }}
                >
                  {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  {t("communityFeed.post")}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : !isMember && !isLocallyBanned ? (
        <div className="bg-gradient-to-br from-primary-500/10 to-cyan-500/5 border border-primary-500/30 rounded-2xl p-6 text-center">
          <Sparkles className="w-8 h-8 mx-auto mb-2 text-primary-400" />
          <h3 className="text-base font-bold text-zinc-100 mb-1">{t("communityFeed.joinPromptTitle")}</h3>
          <p className="text-sm text-zinc-400 mb-4">
            {t("communityFeed.joinPromptBody")}
          </p>
        </div>
      ) : null}

      {/* Lista */}
      {loading ? (
        <FeedSkeleton />
      ) : posts.length === 0 ? (
        <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-10 text-center">
          <MessageCircle className="w-12 h-12 mx-auto mb-4 text-zinc-700" />
          <h3 className="text-lg font-bold text-zinc-200 mb-2">{t("communityFeed.emptyTitle")}</h3>
          <p className="text-sm text-zinc-500">
            {canPost
              ? t("communityFeed.emptyBodyCanPost")
              : t("communityFeed.emptyBodyReadOnly")}
          </p>
        </div>
      ) : (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} hideCommunityBadge />
          ))}

          {cursor && (
            <div className="flex justify-center py-4">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-sm font-semibold text-zinc-300 transition-colors disabled:opacity-50"
              >
                {loadingMore ? <Loader2 className="w-4 h-4 animate-spin" /> : t("communityFeed.loadMore")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FeedSkeleton() {
  return (
    <div className="space-y-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="bg-surface-card border border-slate-800/60 rounded-2xl p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-11 h-11 rounded-full bg-slate-800 animate-pulse" />
            <div className="flex-1 space-y-2">
              <div className="h-3 w-32 bg-slate-800 rounded animate-pulse" />
              <div className="h-3 w-24 bg-slate-800/60 rounded animate-pulse" />
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-3 bg-slate-800/60 rounded animate-pulse" />
            <div className="h-3 w-4/5 bg-slate-800/60 rounded animate-pulse" />
          </div>
        </div>
      ))}
    </div>
  );
}
