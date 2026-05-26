"use client";

import { useState, useRef, useCallback } from "react";
import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { cn } from "@/lib/utils";
import { Check, CheckCheck } from "lucide-react";
import { ReactionPicker } from "./reaction-picker";

interface MessageData {
  id: string;
  senderId: string;
  type: "text" | "image";
  content: string | null;
  imageUrl: string | null;
  readAt: string | null;
  createdAt: string;
  sender: { id: string; name: string | null; image: string | null };
  reactions: { id: string; userId: string; emoji: string }[];
}

interface MessageBubbleProps {
  message: MessageData;
  onReaction: (messageId: string, emoji: string) => void;
  currentUserId: string;
  isFirst: boolean;
  isLast: boolean;
  friendName?: string | null;
  friendImage?: string | null;
}

function formatTime(dateStr: string, intlLocale: string): string {
  return new Date(dateStr).toLocaleTimeString(intlLocale, { hour: "2-digit", minute: "2-digit" });
}

function formatFullDate(dateStr: string, intlLocale: string): string {
  return new Date(dateStr).toLocaleString(intlLocale, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MessageBubble({
  message,
  onReaction,
  currentUserId,
  isFirst,
  isLast,
  friendName,
  friendImage,
}: MessageBubbleProps) {
  const t = useTranslations("messages");
  const intlLocale = useIntlLocale();
  const isSent = message.senderId === currentUserId;
  const [showReactions, setShowReactions] = useState(false);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleTouchStart = useCallback(() => {
    longPressRef.current = setTimeout(() => {
      setShowReactions(true);
    }, 400);
  }, []);

  const handleTouchEnd = useCallback(() => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  }, []);

  // Group reactions by emoji
  const reactionGroups = message.reactions.reduce<Record<string, { count: number; userReacted: boolean }>>((acc, r) => {
    if (!acc[r.emoji]) acc[r.emoji] = { count: 0, userReacted: false };
    acc[r.emoji].count++;
    if (r.userId === currentUserId) acc[r.emoji].userReacted = true;
    return acc;
  }, {});

  const hasReactions = Object.keys(reactionGroups).length > 0;

  // Determine border radius based on grouping position
  const getBubbleRadius = () => {
    if (isSent) {
      if (isFirst && isLast) return "rounded-2xl rounded-br-sm";
      if (isFirst) return "rounded-2xl rounded-br-md";
      if (isLast) return "rounded-2xl rounded-br-sm";
      return "rounded-2xl";
    } else {
      if (isFirst && isLast) return "rounded-2xl rounded-bl-sm";
      if (isFirst) return "rounded-2xl rounded-bl-md";
      if (isLast) return "rounded-2xl rounded-bl-sm";
      return "rounded-2xl";
    }
  };

  const initials = (friendName || "?").charAt(0).toUpperCase();

  return (
    <div
      className={cn(
        "flex max-w-[75%] group relative animate-in fade-in duration-200",
        isSent ? "self-end" : "self-start",
        !isLast ? "mb-0.5" : "mb-3"
      )}
    >
      {/* Avatar area for received messages */}
      {!isSent && (
        <div className="flex-shrink-0 mr-2 self-end">
          {isLast ? (
            <div className="w-7 h-7 rounded-full bg-zinc-700 flex items-center justify-center overflow-hidden">
              {friendImage ? (
                <img src={friendImage} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-[10px] font-bold text-zinc-400">{initials}</span>
              )}
            </div>
          ) : (
            <div className="w-7" />
          )}
        </div>
      )}

      <div className="flex flex-col min-w-0">
        {/* Sender name for first message in group (received only) */}
        {!isSent && isFirst && (
          <span className="text-[11px] font-medium text-zinc-500 mb-0.5 ml-1">
            {friendName || t("userFallback")}
          </span>
        )}

        <div
          className="relative flex flex-col items-stretch"
          onMouseEnter={() => setShowReactions(true)}
          onMouseLeave={() => setShowReactions(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          onTouchMove={handleTouchEnd}
        >
          {/* Reaction picker — above on mobile, side on desktop */}
          {showReactions && (
            <>
              {/* Mobile: backdrop to close */}
              <div
                className="lg:hidden fixed inset-0 z-10"
                onClick={() => setShowReactions(false)}
                onTouchEnd={(e) => { e.stopPropagation(); setShowReactions(false); }}
              />
              <div className={cn(
                "absolute z-20",
                // Mobile: centered above the bubble
                "bottom-full mb-2 left-1/2 -translate-x-1/2",
                // Desktop: side of the bubble
                "lg:bottom-auto lg:top-0 lg:translate-x-0",
                isSent ? "lg:left-auto lg:right-full lg:mr-1" : "lg:left-full lg:right-auto lg:ml-1"
              )}>
                <ReactionPicker
                  messageId={message.id}
                  currentUserId={currentUserId}
                  existingReactions={message.reactions}
                  onReact={(msgId, emoji) => {
                    onReaction(msgId, emoji);
                    setShowReactions(false);
                  }}
                />
              </div>
            </>
          )}

          {/* Bubble */}
          <div
            className={cn(
              "relative px-3.5 py-2 shadow-sm",
              getBubbleRadius(),
              isSent
                ? "bg-gradient-to-br from-primary-600 to-primary-500 text-white"
                : "bg-surface-elevated text-zinc-100"
            )}
          >
            {/* Image */}
            {message.type === "image" && message.imageUrl && (
              <div className="mb-1.5 -mx-1 -mt-0.5">
                <img
                  src={message.imageUrl}
                  alt=""
                  className="max-w-[250px] rounded-xl object-cover cursor-pointer"
                  onClick={() => window.open(message.imageUrl!, "_blank")}
                />
              </div>
            )}

            {/* Text */}
            {message.content && (
              <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
            )}

            {/* Time + read status — only on last message of group */}
            {isLast && (
              <div
                className={cn("flex items-center gap-1 mt-0.5", isSent ? "justify-end" : "justify-start")}
                title={formatFullDate(message.createdAt, intlLocale)}
              >
                <span className={cn(
                  "text-[10px]",
                  isSent ? "text-white/60" : "text-zinc-500"
                )}>
                  {formatTime(message.createdAt, intlLocale)}
                </span>
                {isSent && (
                  message.readAt ? (
                    <CheckCheck className="w-3 h-3 text-primary-300" />
                  ) : (
                    <Check className="w-3 h-3 text-white/50" />
                  )
                )}
              </div>
            )}
          </div>

          {/* Reactions display */}
          {hasReactions && (
            <div className={cn("flex flex-wrap gap-1 mt-1", isSent ? "justify-end" : "justify-start")}>
              {Object.entries(reactionGroups).map(([emoji, data]) => (
                <button
                  key={emoji}
                  onClick={() => onReaction(message.id, emoji)}
                  className={cn(
                    "inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-xs transition-colors border",
                    data.userReacted
                      ? "bg-primary-500/20 border-primary-500/30 text-primary-400"
                      : "bg-zinc-800 border-zinc-700 text-zinc-300 hover:bg-zinc-700"
                  )}
                >
                  <span>{emoji}</span>
                  {data.count > 1 && <span className="text-[10px]">{data.count}</span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
