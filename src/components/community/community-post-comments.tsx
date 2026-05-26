"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Heart, Send, Loader2, Reply } from "lucide-react";
import { resolveRankConfig } from "@/lib/community-rank-utils";
import { cn } from "@/lib/utils";
import { MentionTextarea } from "./mention-textarea";
import { CommentContent } from "./comment-content";

interface Comment {
  id: string;
  content: string;
  likeCount: number;
  replyCount: number;
  parentId: string | null;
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
}

interface RepliesState {
  items: Comment[];
  cursor: string | null;
  expanded: boolean;
  loading: boolean;
}

interface Props {
  postId: string;
  themeColor: string;
  rankConfig: unknown;
  canPost: boolean;
  onCountChange?: (delta: number) => void;
}

export function CommunityPostComments({
  postId,
  themeColor,
  rankConfig,
  canPost,
  onCountChange,
}: Props) {
  const t = useTranslations("community");
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [composing, setComposing] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [repliesById, setRepliesById] = useState<Record<string, RepliesState>>({});
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);

  const fetchComments = useCallback(
    async (cursor?: string) => {
      const url = new URL(
        `/api/communities/posts/${postId}/comments`,
        window.location.origin,
      );
      if (cursor) url.searchParams.set("cursor", cursor);
      const res = await fetch(url.toString());
      if (!res.ok) return null;
      return res.json() as Promise<{ comments: Comment[]; nextCursor: string | null }>;
    },
    [postId],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchComments().then((data) => {
      if (cancelled || !data) return;
      setComments(data.comments);
      setNextCursor(data.nextCursor);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchComments]);

  async function handleSubmit() {
    const content = composing.trim();
    if (!content || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/communities/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error ?? t("comments.commentError"));
        return;
      }
      setComposing("");
      if (data.comment) {
        setComments((prev) => [...prev, data.comment]);
        onCountChange?.(1);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function submitReply(target: Comment) {
    const content = replyDraft.trim();
    if (!content || replySubmitting) return;
    setReplySubmitting(true);
    try {
      const res = await fetch(`/api/communities/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content, parentId: target.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error ?? t("comments.replyError"));
        return;
      }
      const reply: Comment | undefined = data.comment;
      if (reply) {
        const rootId = reply.parentId ?? target.id;
        setRepliesById((prev) => {
          const cur = prev[rootId] ?? { items: [], cursor: null, expanded: true, loading: false };
          return { ...prev, [rootId]: { ...cur, expanded: true, items: [...cur.items, reply] } };
        });
        setComments((prev) =>
          prev.map((c) => (c.id === rootId ? { ...c, replyCount: c.replyCount + 1 } : c)),
        );
        onCountChange?.(1);
      }
      setReplyDraft("");
      setReplyingTo(null);
    } finally {
      setReplySubmitting(false);
    }
  }

  async function loadReplies(rootId: string) {
    const existing = repliesById[rootId];
    if (existing && existing.items.length > 0 && existing.cursor === null) {
      setRepliesById((prev) => ({
        ...prev,
        [rootId]: { ...existing, expanded: !existing.expanded },
      }));
      return;
    }
    setRepliesById((prev) => ({
      ...prev,
      [rootId]: {
        items: existing?.items ?? [],
        cursor: existing?.cursor ?? null,
        expanded: true,
        loading: true,
      },
    }));
    const url = new URL(
      `/api/communities/posts/${postId}/comments`,
      window.location.origin,
    );
    url.searchParams.set("parentId", rootId);
    if (existing?.cursor) url.searchParams.set("cursor", existing.cursor);
    const res = await fetch(url.toString());
    const data = res.ok
      ? ((await res.json()) as { comments: Comment[]; nextCursor: string | null })
      : { comments: [], nextCursor: null };
    setRepliesById((prev) => {
      const cur = prev[rootId];
      const prevItems = cur?.items ?? [];
      return {
        ...prev,
        [rootId]: {
          items: [...prevItems, ...data.comments],
          cursor: data.nextCursor,
          expanded: true,
          loading: false,
        },
      };
    });
  }

  function openReply(target: Comment) {
    setReplyingTo(target.id);
    setReplyDraft(target.author.username ? `@${target.author.username} ` : "");
  }

  async function handleLike(commentId: string, isReply: boolean, rootId?: string) {
    const flip = (c: Comment): Comment =>
      c.id === commentId
        ? {
            ...c,
            likedByMe: !c.likedByMe,
            likeCount: c.likedByMe ? c.likeCount - 1 : c.likeCount + 1,
          }
        : c;

    if (isReply && rootId) {
      setRepliesById((prev) => {
        const cur = prev[rootId];
        if (!cur) return prev;
        return { ...prev, [rootId]: { ...cur, items: cur.items.map(flip) } };
      });
    } else {
      setComments((prev) => prev.map(flip));
    }

    try {
      const res = await fetch(`/api/communities/comments/${commentId}/like`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("like failed");
    } catch {
      if (isReply && rootId) {
        setRepliesById((prev) => {
          const cur = prev[rootId];
          if (!cur) return prev;
          return { ...prev, [rootId]: { ...cur, items: cur.items.map(flip) } };
        });
      } else {
        setComments((prev) => prev.map(flip));
      }
    }
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const data = await fetchComments(nextCursor);
    if (data) {
      setComments((prev) => [...prev, ...data.comments]);
      setNextCursor(data.nextCursor);
    }
    setLoadingMore(false);
  }

  return (
    <div className="mt-4 pt-4 border-t border-slate-700/40 space-y-3">
      {/* Form */}
      {canPost && (
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <MentionTextarea
              value={composing}
              onChange={setComposing}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder={t("comments.shortComposerPlaceholder")}
              maxLength={1000}
              rows={1}
              className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60 resize-none"
            />
          </div>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={submitting || !composing.trim()}
            aria-label={t("comments.sendComment")}
            className="px-3 py-2 rounded-lg disabled:opacity-50 transition-opacity shrink-0"
            style={{ background: `linear-gradient(135deg, ${themeColor}, ${themeColor}cc)` }}
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            ) : (
              <Send className="w-4 h-4 text-white" />
            )}
          </button>
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div key={i} className="h-12 rounded-lg bg-slate-800/30 animate-pulse" />
          ))}
        </div>
      ) : comments.length === 0 ? (
        <p className="text-xs text-zinc-500 text-center py-3">
          {t("comments.emptyCanPost")}
        </p>
      ) : (
        <ul className="space-y-3">
          {comments.map((c) => {
            const rep = repliesById[c.id];
            return (
              <li key={c.id}>
                <CommentRow
                  comment={c}
                  themeColor={themeColor}
                  rankConfig={rankConfig}
                  canPost={canPost}
                  onLike={() => handleLike(c.id, false)}
                  onReply={() => openReply(c)}
                />

                {replyingTo === c.id && (
                  <ReplyComposer
                    value={replyDraft}
                    onChange={setReplyDraft}
                    onCancel={() => {
                      setReplyingTo(null);
                      setReplyDraft("");
                    }}
                    onSubmit={() => submitReply(c)}
                    submitting={replySubmitting}
                    themeColor={themeColor}
                  />
                )}

                {c.replyCount > 0 && (
                  <button
                    onClick={() => loadReplies(c.id)}
                    className="ml-9 mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                    style={{ color: themeColor }}
                  >
                    <span className="w-4 h-px" style={{ background: themeColor }} />
                    {rep?.loading
                      ? t("comments.loading")
                      : rep?.expanded
                        ? t("comments.hideReplies")
                        : t("comments.showReplies", { count: c.replyCount })}
                  </button>
                )}

                {rep?.expanded && rep.items.length > 0 && (
                  <ul className="ml-9 mt-2 space-y-2.5">
                    {rep.items.map((r) => (
                      <li key={r.id}>
                        <CommentRow
                          comment={r}
                          themeColor={themeColor}
                          rankConfig={rankConfig}
                          canPost={canPost}
                          onLike={() => handleLike(r.id, true, c.id)}
                          onReply={() => openReply(r)}
                        />
                        {replyingTo === r.id && (
                          <ReplyComposer
                            value={replyDraft}
                            onChange={setReplyDraft}
                            onCancel={() => {
                              setReplyingTo(null);
                              setReplyDraft("");
                            }}
                            onSubmit={() => submitReply(r)}
                            submitting={replySubmitting}
                            themeColor={themeColor}
                          />
                        )}
                      </li>
                    ))}
                    {rep.cursor && (
                      <button
                        onClick={() => loadReplies(c.id)}
                        disabled={rep.loading}
                        className="text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
                      >
                        {rep.loading ? t("comments.loading") : t("comments.loadMoreReplies")}
                      </button>
                    )}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {nextCursor && (
        <div className="text-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
          >
            {loadingMore ? t("comments.loading") : t("comments.loadMoreComments")}
          </button>
        </div>
      )}
    </div>
  );
}

function CommentRow({
  comment: c,
  themeColor,
  rankConfig,
  canPost,
  onLike,
  onReply,
}: {
  comment: Comment;
  themeColor: string;
  rankConfig: unknown;
  canPost: boolean;
  onLike: () => void;
  onReply: () => void;
}) {
  const t = useTranslations("community");
  const rankCfg = resolveRankConfig(rankConfig, c.authorRank);
  const accentColor = rankCfg?.color ?? themeColor;
  const NameTag: React.ElementType = c.author.username ? Link : "span";
  return (
    <div className="flex items-start gap-2.5">
      <div
        className="w-7 h-7 shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated"
        style={
          c.authorRank >= 3
            ? { border: `1.5px solid ${accentColor}`, boxShadow: `0 0 6px ${accentColor}40` }
            : { border: "1.5px solid rgb(63 63 70)" }
        }
      >
        {c.author.image ? (
          <Image
            src={c.author.image}
            alt=""
            width={28}
            height={28}
            className="object-cover w-full h-full"
            unoptimized
          />
        ) : (
          <span className="text-[10px] font-bold text-white">
            {(c.author.name ?? c.author.username ?? "?")[0]?.toUpperCase()}
          </span>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-0.5">
          <NameTag
            {...(c.author.username ? { href: `/u/${c.author.username}` } : {})}
            className={cn(
              "text-xs font-semibold truncate",
              c.author.username && "hover:underline",
            )}
            style={c.authorRank >= 3 ? { color: accentColor } : undefined}
          >
            {c.author.name ?? c.author.username ?? t("comments.anonymous")}
          </NameTag>
          <span className="text-[10px] text-zinc-500 whitespace-nowrap">
            {formatRelative(c.createdAt)}
          </span>
        </div>
        <CommentContent
          content={c.content}
          mentionColor={accentColor}
          className="text-sm text-zinc-200 whitespace-pre-wrap break-words leading-relaxed"
        />
        <div className="flex items-center gap-1 mt-1">
          <button
            type="button"
            onClick={onLike}
            disabled={!canPost}
            className={cn(
              "inline-flex items-center gap-1 text-xs disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
              c.likedByMe ? "text-rose-400" : "text-zinc-500 hover:text-rose-400",
            )}
          >
            <Heart className={cn("w-3 h-3 transition-transform", c.likedByMe && "fill-current scale-110")} />
            <span className="tabular-nums">{c.likeCount}</span>
          </button>
          {canPost && (
            <button
              type="button"
              onClick={onReply}
              className="inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-200 transition-colors ml-1"
            >
              <Reply className="w-3 h-3" />
              {t("comments.reply")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ReplyComposer({
  value,
  onChange,
  onCancel,
  onSubmit,
  submitting,
  themeColor,
}: {
  value: string;
  onChange: (v: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitting: boolean;
  themeColor: string;
}) {
  const t = useTranslations("community");
  return (
    <div className="ml-9 mt-2 flex gap-2 items-end">
      <div className="flex-1">
        <MentionTextarea
          value={value}
          onChange={onChange}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder={t("comments.inlineReplyPlaceholder")}
          maxLength={1000}
          rows={1}
          autoFocus
          className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500/60 resize-none"
        />
      </div>
      <button
        type="button"
        onClick={onSubmit}
        disabled={submitting || !value.trim()}
        aria-label={t("comments.sendReply")}
        className="px-3 py-2 rounded-lg disabled:opacity-50 transition-opacity shrink-0"
        style={{ background: `linear-gradient(135deg, ${themeColor}, ${themeColor}cc)` }}
      >
        {submitting ? (
          <Loader2 className="w-4 h-4 text-white animate-spin" />
        ) : (
          <Send className="w-4 h-4 text-white" />
        )}
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="px-2 py-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors shrink-0"
      >
        {t("comments.cancel")}
      </button>
    </div>
  );
}

function formatRelative(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const seconds = Math.floor(diff / 1000);
  if (seconds < 60) return "agora";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return `${days}d`;
}
