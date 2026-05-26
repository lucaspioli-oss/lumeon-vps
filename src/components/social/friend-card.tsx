"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MoreHorizontal, UserMinus, MessageCircle } from "lucide-react";
import { useTranslations } from "next-intl";
import { getOnlineStatus, getOnlineLabel } from "@/lib/online-status";

interface FriendData {
  friendshipId: string;
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  globalStreak: number;
  lastSeenAt: string | null;
}

interface FriendCardProps {
  friend: FriendData;
  onRemove: (friendshipId: string) => void;
}

export function FriendCard({ friend, onRemove }: FriendCardProps) {
  const t = useTranslations("social");
  const router = useRouter();
  const [showMenu, setShowMenu] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState(false);
  const status = getOnlineStatus(friend.lastSeenAt);
  const statusLabel = getOnlineLabel(friend.lastSeenAt);

  const handleMessage = async () => {
    if (loadingMsg) return;
    setLoadingMsg(true);
    try {
      const res = await fetch("/api/messages/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendId: friend.id }),
      });
      if (res.ok) {
        const data = await res.json();
        router.push(`/messages?c=${data.conversationId}`);
      }
    } catch {
      // silent
    } finally {
      setLoadingMsg(false);
    }
  };

  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface-card hover:border-zinc-300 dark:hover:border-zinc-700 transition-colors">
      <Link
        href={`/u/${friend.username}`}
        className="flex items-center gap-3 flex-1 min-w-0"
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
        <div className="min-w-0">
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">
            {friend.name || t("fallbackUser")}
          </p>
          <p className="text-xs text-zinc-500 truncate">
            @{friend.username} · {t("friendCard.level", { level: friend.level })}
            {friend.globalStreak > 0 && ` · 🔥 ${friend.globalStreak}`}
            {status === "online" && <span className="text-green-500"> · {t("friendCard.online")}</span>}
            {status === "recent" && <span className="text-amber-400"> · {statusLabel}</span>}
          </p>
        </div>
      </Link>

      <div className="flex items-center gap-1 flex-shrink-0">
        <button
          onClick={handleMessage}
          disabled={loadingMsg}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50"
          title={t("friendCard.sendMessage")}
        >
          <MessageCircle className="w-4 h-4 text-zinc-400" />
        </button>

        <div className="relative">
        <button
          onClick={() => setShowMenu(!showMenu)}
          className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
        >
          <MoreHorizontal className="w-4 h-4 text-zinc-400" />
        </button>

        {showMenu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => { setShowMenu(false); setConfirming(false); }} />
            <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-surface-elevated border border-zinc-200 dark:border-zinc-700 rounded-lg shadow-lg py-1 min-w-[160px]">
              {confirming ? (
                <button
                  onClick={() => {
                    onRemove(friend.friendshipId);
                    setShowMenu(false);
                    setConfirming(false);
                  }}
                  className="w-full px-3 py-2 text-left text-sm text-red-500 hover:bg-red-500/10 flex items-center gap-2"
                >
                  <UserMinus className="w-4 h-4" />
                  {t("friendCard.confirmRemove")}
                </button>
              ) : (
                <button
                  onClick={() => setConfirming(true)}
                  className="w-full px-3 py-2 text-left text-sm text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2"
                >
                  <UserMinus className="w-4 h-4" />
                  {t("friendCard.removeFriend")}
                </button>
              )}
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  );
}
