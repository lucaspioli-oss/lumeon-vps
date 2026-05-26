"use client";

import { useTranslations } from "next-intl";
import { useIntlLocale } from "@/lib/hooks/use-date-locale";
import { cn } from "@/lib/utils";
import { getOnlineStatus } from "@/lib/online-status";
import { usePresence } from "@/contexts/presence-context";
import type { ConversationPreview } from "@/app/messages/messages-client";

interface ConversationItemProps {
  conversation: ConversationPreview;
  active: boolean;
  onSelect: (id: string) => void;
}

function formatRelativeTime(
  dateStr: string,
  t: (key: string, values?: Record<string, string | number>) => string,
  intlLocale: string,
): string {
  const now = Date.now();
  const date = new Date(dateStr).getTime();
  const diffMs = now - date;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMs / 3600000);
  const diffDay = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return t("relativeTime.now");
  if (diffMin < 60) return t("relativeTime.minutes", { count: diffMin });
  if (diffHr < 24) return t("relativeTime.hours", { count: diffHr });
  if (diffDay === 1) return t("relativeTime.yesterday");
  if (diffDay < 7) return t("relativeTime.days", { count: diffDay });
  return new Date(dateStr).toLocaleDateString(intlLocale, { day: "2-digit", month: "2-digit" });
}

export function ConversationItem({ conversation, active, onSelect }: ConversationItemProps) {
  const t = useTranslations("messages");
  const intlLocale = useIntlLocale();
  const { friend, lastMessage, unreadCount } = conversation;
  const { isOnline } = usePresence();
  // Presença realtime tem prioridade; lastSeenAt é fallback ("recente").
  const status = isOnline(friend.id) ? "online" : getOnlineStatus(friend.lastSeenAt);

  let preview = "";
  if (lastMessage) {
    if (lastMessage.type === "image") {
      preview = lastMessage.content ? `📷 ${lastMessage.content}` : t("preview.image");
    } else {
      preview = lastMessage.content || "";
    }
  }

  return (
    <button
      onClick={() => onSelect(conversation.id)}
      className={cn(
        "w-full flex items-center gap-3 p-3 rounded-xl transition-colors text-left",
        active
          ? "bg-primary-500/10 border border-primary-500/30"
          : "hover:bg-zinc-50 dark:hover:bg-zinc-800/50 border border-transparent"
      )}
    >
      <div className="relative flex-shrink-0">
        <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden">
          {friend.image ? (
            <img src={friend.image} alt="" className="w-full h-full object-cover" />
          ) : (
            <span className="text-sm font-bold text-zinc-500">
              {(friend.name || "?").charAt(0).toUpperCase()}
            </span>
          )}
        </div>
        {status === "online" && (
          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-500 border-2 border-white dark:border-surface-card" />
        )}
        {status === "recent" && (
          <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-amber-400 border-2 border-white dark:border-surface-card" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className={cn(
            "text-sm truncate",
            unreadCount > 0
              ? "font-bold text-zinc-800 dark:text-zinc-100"
              : "font-medium text-zinc-700 dark:text-zinc-200"
          )}>
            {friend.name || t("userFallback")}
          </p>
          {lastMessage && (
            <span className="text-[10px] text-zinc-400 flex-shrink-0">
              {formatRelativeTime(lastMessage.createdAt, t, intlLocale)}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <p className={cn(
            "text-xs truncate",
            unreadCount > 0
              ? "text-zinc-600 dark:text-zinc-300 font-medium"
              : "text-zinc-500"
          )}>
            {preview || t("preview.noMessage")}
          </p>
          {unreadCount > 0 && (
            <span className="flex-shrink-0 min-w-[18px] h-[18px] rounded-full bg-primary-500 text-white text-[10px] font-bold flex items-center justify-center px-1">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
