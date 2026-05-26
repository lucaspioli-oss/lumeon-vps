"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { MessageBubble } from "./message-bubble";
import { MessageInput } from "./message-input";
import { MessageCircle } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface MessageData {
  id: string;
  conversationId: string;
  senderId: string;
  type: "text" | "image";
  content: string | null;
  imageUrl: string | null;
  readAt: string | null;
  createdAt: string;
  sender: { id: string; name: string | null; image: string | null };
  reactions: { id: string; userId: string; emoji: string }[];
}

interface FriendData {
  id: string;
  name: string | null;
  username: string | null;
  image: string | null;
}

interface ChatViewProps {
  conversationId: string;
  onConversationUpdate: () => void;
  userId: string;
}

function formatDateSeparator(
  dateStr: string,
  labels: { today: string; yesterday: string },
  intlLocale: string,
): string {
  const date = new Date(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.floor((today.getTime() - msgDate.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return labels.today;
  if (diffDays === 1) return labels.yesterday;
  return date.toLocaleDateString(intlLocale, { day: "2-digit", month: "2-digit", year: "numeric" });
}

function isSameDay(a: string, b: string): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

export function ChatView({ conversationId, onConversationUpdate, userId }: ChatViewProps) {
  const t = useTranslations("messages");
  const intlLocale = useIntlLocale();
  const dateLabels = { today: t("dateSeparator.today"), yesterday: t("dateSeparator.yesterday") };
  const [messages, setMessages] = useState<MessageData[]>([]);
  const [friend, setFriend] = useState<FriendData | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pollRef = useRef<NodeJS.Timeout | null>(null);
  const lastMsgIdRef = useRef<string | null>(null);
  const prevConvIdRef = useRef<string | null>(null);

  const markAsRead = useCallback(async () => {
    try {
      await fetch(`/api/messages/conversations/${conversationId}/read`, { method: "POST" });
      onConversationUpdate();
    } catch {
      // silent
    }
  }, [conversationId, onConversationUpdate]);

  const fetchMessages = useCallback(async (isInitial = false) => {
    try {
      const res = await fetch(`/api/messages/conversations/${conversationId}?limit=30`);
      if (!res.ok) return;
      const data = await res.json();
      const msgs: MessageData[] = data.messages || [];

      // Store friend info
      if (data.friend) {
        setFriend(data.friend);
      }

      if (isInitial) {
        setMessages(msgs);
        setHasMore(!!data.nextCursor);
        lastMsgIdRef.current = msgs[0]?.id || null;
        // Scroll to bottom on initial load
        setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        }, 50);
      } else {
        // Polling: only update if new messages arrived
        const newestId = msgs[0]?.id;
        if (newestId && newestId !== lastMsgIdRef.current) {
          setMessages(msgs);
          lastMsgIdRef.current = newestId;
          // Auto-scroll if near bottom
          if (scrollRef.current) {
            const { scrollHeight, scrollTop, clientHeight } = scrollRef.current;
            if (scrollHeight - scrollTop - clientHeight < 150) {
              setTimeout(() => {
                if (scrollRef.current) {
                  scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
                }
              }, 50);
            }
          }
        } else {
          // Even if no new messages, update reactions on existing ones
          setMessages(msgs);
        }
      }

      // Mark as read
      markAsRead();
    } catch {
      // silent
    }
  }, [conversationId, markAsRead]);

  // Load messages when conversation changes
  useEffect(() => {
    if (prevConvIdRef.current !== conversationId) {
      setMessages([]);
      setLoading(true);
      setHasMore(false);
      setFriend(null);
      prevConvIdRef.current = conversationId;
    }

    const init = async () => {
      await fetchMessages(true);
      setLoading(false);
    };
    init();
  }, [conversationId, fetchMessages]);

  // Poll every 3s
  useEffect(() => {
    pollRef.current = setInterval(() => fetchMessages(false), 3000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [fetchMessages]);

  const loadMore = async () => {
    if (loadingMore || !hasMore || messages.length === 0) return;
    setLoadingMore(true);

    const oldestId = messages[messages.length - 1]?.id;
    try {
      const res = await fetch(
        `/api/messages/conversations/${conversationId}?limit=30&cursor=${oldestId}`
      );
      if (!res.ok) return;
      const data = await res.json();
      const olderMsgs: MessageData[] = data.messages || [];
      setMessages((prev) => [...prev, ...olderMsgs]);
      setHasMore(!!data.nextCursor);
    } catch {
      // silent
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSend = async (type: "text" | "image", content?: string, imageUrl?: string) => {
    setSending(true);
    try {
      const res = await fetch(`/api/messages/conversations/${conversationId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, content, imageUrl }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) => [data.message, ...prev]);
        lastMsgIdRef.current = data.message.id;
        onConversationUpdate();
        // Scroll to bottom
        setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        }, 50);
      }
    } catch {
      // silent
    } finally {
      setSending(false);
    }
  };

  const handleReaction = async (messageId: string, emoji: string) => {
    try {
      const res = await fetch("/api/messages/reactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId, emoji }),
      });
      if (res.ok) {
        const data = await res.json();
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId ? { ...m, reactions: data.reactions } : m
          )
        );
      }
    } catch {
      // silent
    }
  };

  // Build render items: messages are newest-first, flex-col-reverse displays them.
  // We need to compute grouping (isFirst/isLast) and date separators.
  // In the array, index 0 = newest. With flex-col-reverse, index 0 renders at bottom.
  // A "group" = consecutive messages from the same sender on the same day.
  // isFirst = first message of the group (visually top = higher index in array)
  // isLast = last message of the group (visually bottom = lower index in array)
  const renderMessages = () => {
    if (messages.length === 0) return null;

    const items: React.ReactNode[] = [];

    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      // In newest-first order: prev (i-1) = newer message, next (i+1) = older message
      // Visually: next (i+1) is above, prev (i-1) is below (due to flex-col-reverse)
      const newerMsg = i > 0 ? messages[i - 1] : null;
      const olderMsg = i < messages.length - 1 ? messages[i + 1] : null;

      // isLast = visually bottom of group = no newer message from same sender on same day
      const isLast = !newerMsg ||
        newerMsg.senderId !== msg.senderId ||
        !isSameDay(newerMsg.createdAt, msg.createdAt);

      // isFirst = visually top of group = no older message from same sender on same day
      const isFirst = !olderMsg ||
        olderMsg.senderId !== msg.senderId ||
        !isSameDay(olderMsg.createdAt, msg.createdAt);

      items.push(
        <MessageBubble
          key={msg.id}
          message={msg}
          onReaction={handleReaction}
          currentUserId={userId}
          isFirst={isFirst}
          isLast={isLast}
          friendName={friend?.name}
          friendImage={friend?.image}
        />
      );

      // Date separator: if the older message (i+1) is on a different day, insert separator
      // The separator visually appears above this message (between older and this)
      if (olderMsg && !isSameDay(msg.createdAt, olderMsg.createdAt)) {
        items.push(
          <div key={`sep-${msg.id}`} className="flex justify-center my-4">
            <span className="text-xs text-zinc-500 bg-surface-card px-3 py-1 rounded-full border border-zinc-800/50">
              {formatDateSeparator(msg.createdAt, dateLabels, intlLocale)}
            </span>
          </div>
        );
      }
    }

    // Date separator for the oldest visible message (top of the chat)
    if (messages.length > 0) {
      const oldestMsg = messages[messages.length - 1];
      items.push(
        <div key={`sep-top`} className="flex justify-center my-4">
          <span className="text-xs text-zinc-500 bg-surface-card px-3 py-1 rounded-full border border-zinc-800/50">
            {formatDateSeparator(oldestMsg.createdAt, dateLabels, intlLocale)}
          </span>
        </div>
      );
    }

    return items;
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center h-full">
        <DotSpinner size="md" className="text-primary-400" />
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages area - flex-col-reverse for natural bottom-anchored scroll */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto flex flex-col-reverse px-4 py-3"
      >
        {renderMessages()}

        {/* Load more */}
        {hasMore && (
          <div className="flex justify-center py-3">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="text-xs text-primary-400 hover:text-primary-300 transition-colors disabled:opacity-50"
            >
              {loadingMore ? (
                <DotSpinner size="sm" />
              ) : (
                t("chat.loadOlder")
              )}
            </button>
          </div>
        )}

        {messages.length === 0 && (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
            <div className="w-14 h-14 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center mb-4">
              <MessageCircle className="w-7 h-7 text-primary-400" />
            </div>
            <p className="text-sm font-medium text-zinc-200 mb-1">
              {t("chat.emptyTitle")}
            </p>
            <p className="text-xs text-zinc-500">
              {t("chat.emptyBody")}
            </p>
          </div>
        )}
      </div>

      {/* Input */}
      <MessageInput onSend={handleSend} disabled={sending} />
    </div>
  );
}
