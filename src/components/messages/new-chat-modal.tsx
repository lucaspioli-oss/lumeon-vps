"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { X, Search, MessageCircle } from "lucide-react";
import { getOnlineStatus } from "@/lib/online-status";

interface Friend {
  friendshipId: string;
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  lastSeenAt: string | null;
}

interface NewChatModalProps {
  onClose: () => void;
  onSelectConversation: (conversationId: string) => void;
}

export function NewChatModal({ onClose, onSelectConversation }: NewChatModalProps) {
  const t = useTranslations("messages");
  const [friends, setFriends] = useState<Friend[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/friends")
      .then((r) => r.json())
      .then((data) => setFriends(data.friends || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = friends.filter((f) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      f.name?.toLowerCase().includes(q) ||
      f.username?.toLowerCase().includes(q)
    );
  });

  // Sort: online first
  const sorted = [...filtered].sort((a, b) => {
    const sa = getOnlineStatus(a.lastSeenAt);
    const sb = getOnlineStatus(b.lastSeenAt);
    const order = { online: 0, recent: 1, offline: 2 };
    return order[sa] - order[sb];
  });

  const handleSelect = async (friendId: string) => {
    if (creating) return;
    setCreating(friendId);
    try {
      const res = await fetch("/api/messages/conversations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendId }),
      });
      if (res.ok) {
        const data = await res.json();
        onSelectConversation(data.conversationId);
      }
    } catch {
      // silent
    } finally {
      setCreating(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-md max-h-[80vh] bg-white dark:bg-surface-card rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-base font-bold text-zinc-800 dark:text-zinc-100">{t("newChat.title")}</h2>
          <button onClick={onClose} aria-label={t("newChat.close")} className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors">
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        <div className="px-4 py-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("newChat.searchPlaceholder")}
              autoFocus
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-surface-elevated text-sm text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-primary-500 placeholder:text-zinc-400"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 pb-4">
          {loading ? (
            <div className="p-4 space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-3 p-2 animate-pulse">
                  <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-skeleton" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-skeleton" />
                    <div className="h-2.5 w-16 rounded bg-zinc-200 dark:bg-skeleton" />
                  </div>
                </div>
              ))}
            </div>
          ) : sorted.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center px-4">
              <MessageCircle className="w-8 h-8 text-zinc-400 mb-2" />
              <p className="text-sm text-zinc-500">
                {search ? t("newChat.noFriendsFound") : t("newChat.noFriends")}
              </p>
            </div>
          ) : (
            sorted.map((f) => {
              const status = getOnlineStatus(f.lastSeenAt);
              return (
                <button
                  key={f.id}
                  onClick={() => handleSelect(f.id)}
                  disabled={creating === f.id}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors disabled:opacity-50"
                >
                  <div className="relative flex-shrink-0">
                    <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center overflow-hidden">
                      {f.image ? (
                        <img src={f.image} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-sm font-bold text-zinc-500">
                          {(f.name || "?").charAt(0).toUpperCase()}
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
                  <div className="min-w-0 text-left">
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">
                      {f.name || t("newChat.userFallback")}
                    </p>
                    <p className="text-xs text-zinc-500 truncate">
                      {t("newChat.userMeta", { username: f.username ?? "", level: f.level })}
                    </p>
                  </div>
                  {status === "online" && (
                    <span className="ml-auto text-[10px] text-green-500 font-medium flex-shrink-0">{t("newChat.online")}</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
