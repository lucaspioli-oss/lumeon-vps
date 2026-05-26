"use client";

import {
  useState,
  useEffect,
  useRef,
  useCallback,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { Send, Loader2, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  getRealtimeClient,
  communityChannel,
  CHAT_EVENTS,
} from "@/lib/supabase/realtime";
import { MentionTextarea } from "./mention-textarea";
import { CommentContent } from "./comment-content";

interface Author {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
}
interface ChatMessage {
  id: string;
  content: string;
  createdAt: string;
  author: Author;
  authorRank: number;
  authorRankName: string;
}

interface CurrentUser {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

interface Props {
  communityId: string;
  slug: string;
  themeColor: string;
  glowColor: string;
  canPost: boolean;
  currentUser: CurrentUser;
  /** Classe de altura do container (default: tela cheia). */
  heightClass?: string;
}

export function CommunityChat({
  communityId,
  slug,
  themeColor,
  glowColor,
  canPost,
  currentUser,
  heightClass = "h-[calc(100dvh-230px)] min-h-[440px]",
}: Props) {
  const t = useTranslations("community");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [onlineCount, setOnlineCount] = useState(1);
  const [typingUsers, setTypingUsers] = useState<Record<string, string>>({});
  const [atBottom, setAtBottom] = useState(true);
  const [unseen, setUnseen] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTypingSent = useRef(0);
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const seenIds = useRef<Set<string>>(new Set());

  const markRead = useCallback(() => {
    fetch(`/api/communities/${slug}/chat/read`, { method: "POST" }).catch(() => {});
  }, [slug]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "smooth") => {
    bottomRef.current?.scrollIntoView({ behavior });
    setUnseen(0);
  }, []);

  // Carrega histórico inicial
  useEffect(() => {
    if (!canPost) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/communities/${slug}/chat`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        const msgs: ChatMessage[] = data.messages ?? [];
        msgs.forEach((m) => seenIds.current.add(m.id));
        setMessages(msgs);
        setOlderCursor(data.nextCursor);
        setLoading(false);
        markRead();
        requestAnimationFrame(() => scrollToBottom("auto"));
      });
    return () => {
      cancelled = true;
    };
  }, [slug, canPost, markRead, scrollToBottom]);

  const appendMessage = useCallback(
    (msg: ChatMessage) => {
      if (seenIds.current.has(msg.id)) return;
      seenIds.current.add(msg.id);
      setMessages((prev) => [...prev, msg]);
      const mine = msg.author.id === currentUser.id;
      const el = scrollRef.current;
      const near =
        !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      if (mine || near) {
        requestAnimationFrame(() => scrollToBottom(mine ? "auto" : "smooth"));
      } else {
        setUnseen((n) => n + 1);
      }
      if (document.visibilityState === "visible") markRead();
    },
    [currentUser.id, scrollToBottom, markRead],
  );

  // Realtime: broadcast (mensagens + typing) + presence (online no chat)
  useEffect(() => {
    if (!canPost) return;
    const sb = getRealtimeClient();
    if (!sb) return;
    const channel = sb.channel(communityChannel(communityId), {
      config: { presence: { key: currentUser.id }, broadcast: { self: false } },
    });

    channel
      .on("broadcast", { event: CHAT_EVENTS.newMessage }, (p) => {
        appendMessage(p.payload as ChatMessage);
      })
      .on("broadcast", { event: CHAT_EVENTS.typing }, (p) => {
        const { userId, name } = p.payload as { userId: string; name: string };
        if (userId === currentUser.id) return;
        setTypingUsers((prev) => ({ ...prev, [userId]: name }));
        clearTimeout(typingTimers.current[userId]);
        typingTimers.current[userId] = setTimeout(() => {
          setTypingUsers((prev) => {
            const next = { ...prev };
            delete next[userId];
            return next;
          });
        }, 3500);
      })
      .on("presence", { event: "sync" }, () => {
        setOnlineCount(Object.keys(channel.presenceState()).length || 1);
      });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          name: currentUser.name ?? currentUser.username ?? t("chat.memberFallback"),
          image: currentUser.image,
        });
      }
    });

    return () => {
      Object.values(typingTimers.current).forEach(clearTimeout);
      sb.removeChannel(channel);
    };
  }, [communityId, canPost, currentUser, appendMessage]);

  async function loadOlder() {
    if (!olderCursor || loadingOlder) return;
    setLoadingOlder(true);
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const res = await fetch(
      `/api/communities/${slug}/chat?cursor=${olderCursor}`,
    );
    if (res.ok) {
      const data = await res.json();
      const older: ChatMessage[] = data.messages ?? [];
      older.forEach((m) => seenIds.current.add(m.id));
      setMessages((prev) => [...older, ...prev]);
      setOlderCursor(data.nextCursor);
      // mantém a posição de scroll após prepend
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight;
      });
    }
    setLoadingOlder(false);
  }

  function broadcastTyping() {
    const now = Date.now();
    if (now - lastTypingSent.current < 2000) return;
    lastTypingSent.current = now;
    const sb = getRealtimeClient();
    sb?.channel(communityChannel(communityId)).send({
      type: "broadcast",
      event: CHAT_EVENTS.typing,
      payload: {
        userId: currentUser.id,
        name: currentUser.name ?? currentUser.username ?? t("chat.memberFallback"),
      },
    });
  }

  async function send() {
    const content = draft.trim();
    if (!content || sending) return;
    setSending(true);
    setDraft("");
    try {
      const res = await fetch(`/api/communities/${slug}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        alert(data.error ?? t("chat.sendError"));
        setDraft(content);
        return;
      }
      if (data.message) appendMessage(data.message);
    } finally {
      setSending(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function onScroll() {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    setAtBottom(near);
    if (near) setUnseen(0);
  }

  const typingNames = Object.values(typingUsers);

  return (
    <div className={cn("flex flex-col bg-surface-card border border-slate-800/60 rounded-2xl overflow-hidden", heightClass)}>
      {/* Header: online agora */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800/60 bg-slate-900/30">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-400" />
          </span>
          <span className="text-sm font-semibold text-zinc-300 tabular-nums">
            {onlineCount} {t("chat.online")}
          </span>
        </div>
        <span className="text-[11px] text-zinc-500">{t("chat.communityChat")}</span>
      </div>

      {/* Mensagens */}
      <div
        ref={scrollRef}
        onScroll={onScroll}
        className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
      >
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn("flex gap-2", i % 2 === 0 && "flex-row-reverse")}
              >
                <div className="w-8 h-8 rounded-full bg-slate-800 animate-pulse shrink-0" />
                <div className="h-10 w-2/5 bg-slate-800/60 rounded-2xl animate-pulse" />
              </div>
            ))}
          </div>
        ) : (
          <>
            {olderCursor && (
              <div className="text-center pb-2">
                <button
                  onClick={loadOlder}
                  disabled={loadingOlder}
                  className="text-xs text-zinc-400 hover:text-zinc-200 disabled:opacity-50"
                >
                  {loadingOlder ? t("chat.loading") : t("chat.loadOlder")}
                </button>
              </div>
            )}
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <p className="text-sm text-zinc-500 text-center px-6">
                  {t("chat.emptyTitle")}
                  <br />
                  {canPost ? t("chat.emptyCanPost") : t("chat.emptyReadOnly")}
                </p>
              </div>
            ) : (
              messages.map((m, i) => {
                const prev = messages[i - 1];
                const mine = m.author.id === currentUser.id;
                const grouped =
                  prev &&
                  prev.author.id === m.author.id &&
                  new Date(m.createdAt).getTime() -
                    new Date(prev.createdAt).getTime() <
                    5 * 60 * 1000;
                return (
                  <ChatBubble
                    key={m.id}
                    message={m}
                    mine={mine}
                    grouped={!!grouped}
                    themeColor={themeColor}
                    glowColor={glowColor}
                  />
                );
              })
            )}
            <div ref={bottomRef} />
          </>
        )}
      </div>

      {/* Typing + jump to bottom */}
      <div className="relative">
        {!atBottom && unseen > 0 && (
          <button
            onClick={() => scrollToBottom()}
            className="absolute -top-12 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-white shadow-lg z-10"
            style={{ background: themeColor, boxShadow: `0 4px 16px ${themeColor}66` }}
          >
            <ArrowDown className="w-3.5 h-3.5" />
            {t("chat.newMessages", { count: unseen })}
          </button>
        )}
        {typingNames.length > 0 && (
          <div className="px-4 py-1 text-[11px] text-zinc-400 italic">
            {typingNames.length === 1
              ? t("chat.typingOne", { name: typingNames[0] })
              : t("chat.typingMany", { count: typingNames.length })}
          </div>
        )}
      </div>

      {/* Input */}
      {canPost ? (
        <div className="flex gap-2 items-end p-3 border-t border-slate-800/60 bg-slate-900/30">
          <div className="flex-1">
            <MentionTextarea
              value={draft}
              onChange={(v) => {
                setDraft(v);
                broadcastTyping();
              }}
              onKeyDown={onKeyDown}
              placeholder={t("chat.inputPlaceholder")}
              maxLength={2000}
              rows={1}
              className="w-full px-3.5 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 resize-none max-h-32"
            />
          </div>
          <button
            onClick={send}
            disabled={sending || !draft.trim()}
            aria-label={t("chat.send")}
            className="px-3.5 py-2.5 rounded-xl disabled:opacity-50 transition-opacity shrink-0"
            style={{ background: `linear-gradient(135deg, ${themeColor}, ${glowColor})` }}
          >
            {sending ? (
              <Loader2 className="w-5 h-5 text-white animate-spin" />
            ) : (
              <Send className="w-5 h-5 text-white" />
            )}
          </button>
        </div>
      ) : (
        <div className="p-4 border-t border-slate-800/60 text-center text-sm text-zinc-500">
          {t("chat.joinToChat")}
        </div>
      )}
    </div>
  );
}

function ChatBubble({
  message: m,
  mine,
  grouped,
  themeColor,
  glowColor,
}: {
  message: ChatMessage;
  mine: boolean;
  grouped: boolean;
  themeColor: string;
  glowColor: string;
}) {
  const t = useTranslations("community");
  const intlLocale = useIntlLocale();
  return (
    <div
      className={cn(
        "flex gap-2 items-end",
        mine ? "flex-row-reverse" : "flex-row",
        grouped ? "mt-0.5" : "mt-3",
      )}
    >
      {/* Avatar (só na primeira da sequência, e só dos outros) */}
      {!mine &&
        (grouped ? (
          <div className="w-8 shrink-0" />
        ) : (
          <Link href={m.author.username ? `/u/${m.author.username}` : "#"} className="shrink-0">
            <div
              className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center bg-surface-elevated"
              style={
                m.authorRank >= 3
                  ? { border: `1.5px solid ${themeColor}`, boxShadow: `0 0 6px ${themeColor}40` }
                  : { border: "1.5px solid rgb(63 63 70)" }
              }
            >
              {m.author.image ? (
                <Image
                  src={m.author.image}
                  alt=""
                  width={32}
                  height={32}
                  className="object-cover w-full h-full"
                  unoptimized
                />
              ) : (
                <span className="text-[11px] font-bold text-white">
                  {(m.author.name ?? m.author.username ?? "?")[0]?.toUpperCase()}
                </span>
              )}
            </div>
          </Link>
        ))}

      <div className={cn("max-w-[78%] min-w-0", mine && "items-end")}>
        {!mine && !grouped && (
          <Link
            href={m.author.username ? `/u/${m.author.username}` : "#"}
            className="block text-[11px] font-bold mb-0.5 ml-1 truncate hover:underline"
            style={{ color: m.authorRank >= 3 ? themeColor : "rgb(161 161 170)" }}
          >
            {m.author.name ?? m.author.username ?? t("detail.anonymous")}
          </Link>
        )}
        <div
          className={cn(
            "px-3.5 py-2 rounded-2xl",
            mine ? "rounded-br-sm text-white" : "rounded-bl-sm bg-surface-elevated text-zinc-100",
          )}
          style={
            mine
              ? { background: `linear-gradient(135deg, ${themeColor}, ${glowColor})` }
              : undefined
          }
        >
          <CommentContent
            content={m.content}
            mentionColor={mine ? "#fff" : themeColor}
            className="text-sm whitespace-pre-wrap break-words leading-relaxed"
          />
        </div>
        <div
          className={cn(
            "text-[10px] text-zinc-600 mt-0.5",
            mine ? "text-right mr-1" : "ml-1",
          )}
        >
          {formatTime(m.createdAt, intlLocale)}
        </div>
      </div>
    </div>
  );
}

function formatTime(iso: string, intlLocale: string): string {
  return new Date(iso).toLocaleTimeString(intlLocale, {
    hour: "2-digit",
    minute: "2-digit",
  });
}
