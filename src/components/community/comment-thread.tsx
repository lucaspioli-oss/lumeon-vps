"use client";

import { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Heart, Send, Loader2, MessageCircle, Reply } from "lucide-react";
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
  likedByMe: boolean;
  authorRank: number;
  authorRankName: string;
  author: {
    id: string;
    name: string | null;
    username: string | null;
    image: string | null;
  };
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
  glowColor: string;
  canPost: boolean;
  autoFocus?: boolean;
  onCountChange?: (delta: number) => void;
}

export function CommentThread({
  postId,
  themeColor,
  glowColor,
  canPost,
  autoFocus,
  onCountChange,
}: Props) {
  const t = useTranslations("community");
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [composing, setComposing] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [focused, setFocused] = useState(autoFocus ?? false);

  // Replies por comentário top-level
  const [repliesById, setRepliesById] = useState<Record<string, RepliesState>>({});
  // Form de resposta aberto (id do comentário sendo respondido) + rascunho
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replySubmitting, setReplySubmitting] = useState(false);

  const fetchComments = useCallback(
    async (cursorParam?: string) => {
      const url = new URL(
        `/api/communities/posts/${postId}/comments`,
        window.location.origin,
      );
      if (cursorParam) url.searchParams.set("cursor", cursorParam);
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
      setCursor(data.nextCursor);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchComments]);

  async function submitComment() {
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
      setFocused(false);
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
          const cur = prev[rootId] ?? {
            items: [],
            cursor: null,
            expanded: true,
            loading: false,
          };
          return {
            ...prev,
            [rootId]: { ...cur, expanded: true, items: [...cur.items, reply] },
          };
        });
        setComments((prev) =>
          prev.map((c) =>
            c.id === rootId ? { ...c, replyCount: c.replyCount + 1 } : c,
          ),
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
    // Toggle: se já carregado, só inverte expanded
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
    // Pré-preenche a menção de quem está sendo respondido
    setReplyDraft(target.author.username ? `@${target.author.username} ` : "");
  }

  async function toggleLike(commentId: string, isReply: boolean, rootId?: string) {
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
      // revert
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
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const data = await fetchComments(cursor);
    if (data) {
      setComments((prev) => [...prev, ...data.comments]);
      setCursor(data.nextCursor);
    }
    setLoadingMore(false);
  }

  return (
    <div className="space-y-4">
      {/* Composer */}
      {canPost && (
        <div
          className={cn(
            "bg-surface-card border rounded-2xl transition-all",
            focused ? "border-slate-700" : "border-slate-800/60",
          )}
          style={focused ? { boxShadow: `0 0 0 2px ${themeColor}30` } : undefined}
        >
          <MentionTextarea
            value={composing}
            onChange={setComposing}
            onFocus={() => setFocused(true)}
            placeholder={t("comments.composerPlaceholder")}
            maxLength={1000}
            rows={focused ? 3 : 1}
            autoFocus={autoFocus}
            className="w-full px-4 py-3 bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none text-sm leading-relaxed transition-all"
          />
          {focused && (
            <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-800/60 bg-slate-900/30">
              <div className="text-[11px] text-zinc-500 tabular-nums">
                {composing.length}/1000
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setComposing("");
                    setFocused(false);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  {t("comments.cancel")}
                </button>
                <button
                  onClick={submitComment}
                  disabled={submitting || !composing.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50"
                  style={{
                    background: `linear-gradient(135deg, ${themeColor}, ${glowColor})`,
                    boxShadow: `0 0 12px ${themeColor}40`,
                  }}
                >
                  {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                  {t("comments.comment")}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Header */}
      <div className="flex items-center gap-2 px-1">
        <MessageCircle className="w-4 h-4 text-zinc-500" />
        <h3 className="text-sm font-bold text-zinc-300">
          {loading ? t("comments.loadingHeader") : t("comments.countHeader", { count: comments.length })}
        </h3>
      </div>

      {/* List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-slate-800 animate-pulse shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-32 bg-slate-800 rounded animate-pulse" />
                <div className="h-3 bg-slate-800/60 rounded animate-pulse" />
                <div className="h-3 w-4/5 bg-slate-800/60 rounded animate-pulse" />
              </div>
            </div>
          ))}
        </div>
      ) : comments.length === 0 ? (
        <div className="text-center py-8">
          <p className="text-sm text-zinc-500">
            {canPost ? t("comments.emptyCanPost") : t("comments.empty")}
          </p>
        </div>
      ) : (
        <ul className="space-y-1">
          {comments.map((c) => {
            const rep = repliesById[c.id];
            return (
              <li
                key={c.id}
                className="relative pl-4 py-3 rounded-xl hover:bg-slate-900/40 transition-colors group"
              >
                {/* Thread bar */}
                <div
                  className="absolute left-1.5 top-7 bottom-2 w-px rounded-full opacity-30 group-hover:opacity-60 transition-opacity"
                  style={{ background: themeColor }}
                />

                <CommentRow
                  comment={c}
                  themeColor={themeColor}
                  canPost={canPost}
                  onLike={() => toggleLike(c.id, false)}
                  onReply={() => openReply(c)}
                />

                {/* Form de resposta */}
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
                    glowColor={glowColor}
                  />
                )}

                {/* Toggle ver respostas */}
                {c.replyCount > 0 && (
                  <button
                    onClick={() => loadReplies(c.id)}
                    className="ml-12 mt-1 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
                    style={{ color: themeColor }}
                  >
                    <span className="w-5 h-px" style={{ background: themeColor }} />
                    {rep?.loading
                      ? t("comments.loading")
                      : rep?.expanded
                        ? t("comments.hideReplies")
                        : t("comments.showReplies", { count: c.replyCount })}
                  </button>
                )}

                {/* Replies */}
                {rep?.expanded && rep.items.length > 0 && (
                  <ul className="ml-12 mt-2 space-y-1">
                    {rep.items.map((r) => (
                      <li
                        key={r.id}
                        className="py-2 rounded-lg hover:bg-slate-900/40 transition-colors group/reply"
                      >
                        <CommentRow
                          comment={r}
                          themeColor={themeColor}
                          canPost={canPost}
                          compact
                          onLike={() => toggleLike(r.id, true, c.id)}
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
                            glowColor={glowColor}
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

      {cursor && (
        <div className="text-center">
          <button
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

/** Miolo de um comentário (avatar + nome + conteúdo + ações). */
function CommentRow({
  comment: c,
  themeColor,
  canPost,
  compact,
  onLike,
  onReply,
}: {
  comment: Comment;
  themeColor: string;
  canPost: boolean;
  compact?: boolean;
  onLike: () => void;
  onReply: () => void;
}) {
  const t = useTranslations("community");
  const avatarSize = compact ? 28 : 36;
  return (
    <div className="flex items-start gap-3">
      <Link href={c.author.username ? `/u/${c.author.username}` : "#"} className="shrink-0">
        <div
          className="rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated"
          style={{
            width: avatarSize,
            height: avatarSize,
            ...(c.authorRank >= 3
              ? { border: `1.5px solid ${themeColor}`, boxShadow: `0 0 6px ${themeColor}40` }
              : { border: "1.5px solid rgb(63 63 70)" }),
          }}
        >
          {c.author.image ? (
            <Image
              src={c.author.image}
              alt=""
              width={avatarSize}
              height={avatarSize}
              className="object-cover w-full h-full"
              unoptimized
            />
          ) : (
            <span className="text-[11px] font-bold text-white">
              {(c.author.name ?? c.author.username ?? "?")[0]?.toUpperCase()}
            </span>
          )}
        </div>
      </Link>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2 mb-1 flex-wrap">
          <Link
            href={c.author.username ? `/u/${c.author.username}` : "#"}
            className={cn(
              "text-sm font-bold truncate hover:underline",
              c.authorRank >= 5 && "community-name-shimmer",
            )}
            style={
              c.authorRank >= 3 && c.authorRank < 5
                ? { color: themeColor }
                : c.authorRank < 3
                  ? { color: "rgb(228 228 231)" }
                  : undefined
            }
          >
            {c.author.name ?? c.author.username ?? t("comments.anonymous")}
          </Link>
          <span className="text-[10px] text-zinc-600">·</span>
          <span className="text-[10px] font-semibold" style={{ color: themeColor }} title={c.authorRankName}>
            R{c.authorRank}
          </span>
          <span className="text-[10px] text-zinc-600">·</span>
          <span className="text-[10px] text-zinc-500">{formatRelative(c.createdAt)}</span>
        </div>

        <CommentContent
          content={c.content}
          mentionColor={themeColor}
          className="text-sm text-zinc-200 whitespace-pre-wrap break-words leading-relaxed mb-2"
        />

        <div className="flex items-center gap-1">
          <button
            onClick={onLike}
            disabled={!canPost}
            className={cn(
              "inline-flex items-center gap-1.5 px-2 py-1 -ml-2 rounded-md text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
              c.likedByMe
                ? "text-rose-400"
                : "text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10",
            )}
          >
            <Heart className={cn("w-3 h-3", c.likedByMe && "fill-current")} />
            <span className="tabular-nums">{c.likeCount}</span>
          </button>
          {canPost && (
            <button
              onClick={onReply}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-xs font-semibold text-zinc-500 hover:text-zinc-200 hover:bg-slate-800/60 transition-colors"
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

/** Form inline de resposta. */
function ReplyComposer({
  value,
  onChange,
  onCancel,
  onSubmit,
  submitting,
  themeColor,
  glowColor,
}: {
  value: string;
  onChange: (v: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
  submitting: boolean;
  themeColor: string;
  glowColor: string;
}) {
  const t = useTranslations("community");
  return (
    <div
      className="ml-12 mt-2 bg-surface-card border border-slate-700 rounded-xl"
      style={{ boxShadow: `0 0 0 1px ${themeColor}20` }}
    >
      <MentionTextarea
        value={value}
        onChange={onChange}
        placeholder={t("comments.replyPlaceholder")}
        maxLength={1000}
        rows={2}
        autoFocus
        className="w-full px-3 py-2.5 bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none text-sm leading-relaxed"
      />
      <div className="flex items-center justify-between px-3 py-2 border-t border-slate-800/60">
        <div className="text-[11px] text-zinc-500 tabular-nums">{value.length}/1000</div>
        <div className="flex items-center gap-2">
          <button
            onClick={onCancel}
            className="px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            {t("comments.cancel")}
          </button>
          <button
            onClick={onSubmit}
            disabled={submitting || !value.trim()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white transition-all disabled:opacity-50"
            style={{
              background: `linear-gradient(135deg, ${themeColor}, ${glowColor})`,
              boxShadow: `0 0 12px ${themeColor}40`,
            }}
          >
            {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
            {t("comments.reply")}
          </button>
        </div>
      </div>
    </div>
  );
}

function formatRelative(iso: string): string {
  const date = new Date(iso);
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
  return `${Math.floor(days / 30)}mes`;
}
