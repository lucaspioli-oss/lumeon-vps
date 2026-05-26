"use client";

import { useEffect, useState, useCallback } from "react";
import { useTranslations } from "next-intl";
import { Loader2, MessageCircle, Sparkles, Plus, Flame, Clock, TrendingUp } from "lucide-react";
import { PostCard, type PostCardData } from "./post-card";
import { cn } from "@/lib/utils";

type SortMode = "hot" | "recent" | "trending";

interface Props {
  defaultSort?: SortMode;
  /** Quando true, mostra um onboarding em vez de "feed vazio" */
  showOnboarding?: boolean;
}

export function CommFeedList({ defaultSort = "hot", showOnboarding }: Props) {
  const t = useTranslations("community");
  const [sort, setSort] = useState<SortMode>(defaultSort);
  const [posts, setPosts] = useState<PostCardData[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [isFallback, setIsFallback] = useState(false);

  const load = useCallback(async (sortMode: SortMode, cursorParam?: string) => {
    const url = new URL("/api/communities/feed", window.location.origin);
    url.searchParams.set("sort", sortMode);
    if (cursorParam) url.searchParams.set("cursor", cursorParam);
    const res = await fetch(url.toString());
    if (!res.ok) return null;
    return res.json() as Promise<{
      posts: PostCardData[];
      nextCursor: string | null;
      isFallback: boolean;
    }>;
  }, []);

  useEffect(() => {
    setLoading(true);
    let cancelled = false;
    load(sort).then((data) => {
      if (cancelled || !data) return;
      setPosts(data.posts);
      setCursor(data.nextCursor);
      setIsFallback(data.isFallback);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [sort, load]);

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const data = await load(sort, cursor);
    if (data) {
      setPosts((prev) => [...prev, ...data.posts]);
      setCursor(data.nextCursor);
    }
    setLoadingMore(false);
  }

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="sticky top-0 z-10 -mx-4 px-4 py-2 bg-surface-base/95 backdrop-blur border-b border-slate-800/60">
        <div className="flex items-center gap-1">
          <TabBtn active={sort === "hot"} onClick={() => setSort("hot")} icon={<Flame className="w-4 h-4" />}>
            {t("feed.tabHot")}
          </TabBtn>
          <TabBtn active={sort === "trending"} onClick={() => setSort("trending")} icon={<TrendingUp className="w-4 h-4" />}>
            {t("feed.tabTrending")}
          </TabBtn>
          <TabBtn active={sort === "recent"} onClick={() => setSort("recent")} icon={<Clock className="w-4 h-4" />}>
            {t("feed.tabRecent")}
          </TabBtn>
        </div>
      </div>

      {isFallback && !loading && posts.length > 0 && (
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-2xl p-4 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm text-cyan-100 font-semibold mb-1">
              {t("feed.fallbackTitle")}
            </p>
            <p className="text-xs text-cyan-200/70">
              {t("feed.fallbackBody")}
            </p>
          </div>
        </div>
      )}

      {loading ? (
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
                <div className="h-3 w-3/5 bg-slate-800/40 rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : posts.length === 0 ? (
        showOnboarding ? (
          <EmptyOnboarding />
        ) : (
          <EmptyFeed />
        )
      ) : (
        <>
          {posts.map((p) => (
            <PostCard key={p.id} post={p} />
          ))}

          {cursor && (
            <div className="flex justify-center py-4">
              <button
                onClick={loadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-700/60 text-sm font-semibold text-zinc-300 transition-colors disabled:opacity-50"
              >
                {loadingMore ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {t("chat.loading")}
                  </>
                ) : (
                  t("feed.loadMore")
                )}
              </button>
            </div>
          )}

          {!cursor && posts.length > 3 && (
            <div className="text-center py-6 text-xs text-zinc-600">
              {t("feed.reachedEnd")}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold transition-all",
        active
          ? "bg-primary-500/15 text-primary-300 shadow-inner"
          : "text-zinc-400 hover:text-zinc-200 hover:bg-slate-800/40",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

function EmptyFeed() {
  const t = useTranslations("community");
  return (
    <div className="bg-surface-card border border-slate-800/60 rounded-2xl p-10 text-center">
      <MessageCircle className="w-12 h-12 mx-auto mb-4 text-zinc-700" />
      <h3 className="text-lg font-bold text-zinc-200 mb-2">{t("feed.emptyTitle")}</h3>
      <p className="text-sm text-zinc-500">
        {t("feed.emptyBody")}
      </p>
    </div>
  );
}

function EmptyOnboarding() {
  const t = useTranslations("community");
  return (
    <div className="bg-gradient-to-br from-primary-500/10 to-cyan-500/5 border border-primary-500/30 rounded-2xl p-8 text-center">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-primary-500/20 flex items-center justify-center">
        <Plus className="w-8 h-8 text-primary-400" />
      </div>
      <h3 className="text-xl font-bold text-zinc-100 mb-2">{t("feed.onboardingTitle")}</h3>
      <p className="text-sm text-zinc-400 mb-5 max-w-md mx-auto leading-relaxed">
        {t("feed.onboardingBody")}
      </p>
      <a
        href="/comunidade/explorar"
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-600 text-white text-sm font-bold transition-colors"
      >
        {t("feed.onboardingCta")}
      </a>
    </div>
  );
}
