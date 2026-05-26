"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, UserPlus, Bell, Search, Link2, Check as CheckIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { FriendCard } from "./friend-card";
import { FriendRequestCard } from "./friend-request-card";
import { UserSearchModal } from "./user-search-modal";

interface FriendData {
  friendshipId: string;
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  globalStreak: number;
}

interface RequestData {
  friendshipId: string;
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  createdAt: string;
}

type Tab = "friends" | "requests";

interface FriendsSectionProps {
  username?: string;
}

export function FriendsSection({ username }: FriendsSectionProps) {
  const t = useTranslations("social");
  const [tab, setTab] = useState<Tab>("friends");
  const [friends, setFriends] = useState<FriendData[]>([]);
  const [sentRequests, setSentRequests] = useState<RequestData[]>([]);
  const [receivedRequests, setReceivedRequests] = useState<RequestData[]>([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [linkCopied, setLinkCopied] = useState(false);

  const loadFriends = useCallback(async () => {
    try {
      const res = await fetch("/api/friends");
      const data = await res.json();
      setFriends(data.friends || []);
    } catch {
      // silent
    }
  }, []);

  const loadRequests = useCallback(async () => {
    try {
      const res = await fetch("/api/friends/requests");
      const data = await res.json();
      setSentRequests(data.sent || []);
      setReceivedRequests(data.received || []);
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    Promise.all([loadFriends(), loadRequests()]).finally(() => setLoading(false));
  }, [loadFriends, loadRequests]);

  const handleSendRequest = async (username: string) => {
    const res = await fetch("/api/friends", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    if (res.ok) {
      await loadRequests();
    }
  };

  const handleAccept = async (friendshipId: string) => {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "accept" }),
    });
    if (res.ok) {
      await Promise.all([loadFriends(), loadRequests()]);
    }
  };

  const handleReject = async (friendshipId: string) => {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reject" }),
    });
    if (res.ok) {
      await loadRequests();
    }
  };

  const handleCancel = async (friendshipId: string) => {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await loadRequests();
    }
  };

  const handleRemove = async (friendshipId: string) => {
    const res = await fetch(`/api/friends/${friendshipId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setFriends((prev) => prev.filter((f) => f.friendshipId !== friendshipId));
    }
  };

  const pendingCount = receivedRequests.length;

  return (
    <>
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary-400" />
            <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100">
              {t("friends.title")}
            </h2>
            <span className="text-sm text-zinc-500">({friends.length})</span>
          </div>
          <div className="flex items-center gap-2">
            {username && (
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`https://lumeonapp.com/add/${username}`);
                  setLinkCopied(true);
                  setTimeout(() => setLinkCopied(false), 2000);
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-primary-500/30 text-primary-400 hover:bg-primary-500/10 transition-colors"
              >
                {linkCopied ? (
                  <CheckIcon className="w-3.5 h-3.5" />
                ) : (
                  <Link2 className="w-3.5 h-3.5" />
                )}
                {linkCopied ? t("friends.linkCopied") : t("friends.copyLink")}
              </button>
            )}
            <button
              onClick={() => setIsSearchOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary-500 text-white hover:bg-primary-600 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              {t("friends.search")}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-lg">
          <button
            onClick={() => setTab("friends")}
            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
              tab === "friends"
                ? "bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            {t("friends.tabFriends")}
          </button>
          <button
            onClick={() => setTab("requests")}
            className={`flex-1 px-3 py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
              tab === "requests"
                ? "bg-white dark:bg-surface-card text-zinc-800 dark:text-zinc-100 shadow-sm"
                : "text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            }`}
          >
            <Bell className="w-3.5 h-3.5" />
            {t("friends.tabRequests")}
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary-500 text-white min-w-[18px] text-center">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        {/* Content */}
        {loading ? (
          <div className="text-center py-8 text-sm text-zinc-500">{t("friends.loading")}</div>
        ) : (
          <>
            {/* Friends tab */}
            {tab === "friends" && (
              <div className="space-y-2">
                {friends.length === 0 ? (
                  <div className="text-center py-8">
                    <Users className="w-10 h-10 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
                    <p className="text-sm text-zinc-500 mb-3">{t("friends.empty")}</p>
                    <button
                      onClick={() => setIsSearchOpen(true)}
                      className="text-sm text-primary-500 hover:text-primary-400 font-medium"
                    >
                      {t("friends.searchFriends")}
                    </button>
                  </div>
                ) : (
                  friends.map((f) => (
                    <FriendCard key={f.friendshipId} friend={f} onRemove={handleRemove} />
                  ))
                )}
              </div>
            )}

            {/* Requests tab */}
            {tab === "requests" && (
              <div className="space-y-4">
                {receivedRequests.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                      {t("friends.received", { count: receivedRequests.length })}
                    </h3>
                    <div className="space-y-2">
                      {receivedRequests.map((r) => (
                        <FriendRequestCard
                          key={r.friendshipId}
                          user={r}
                          type="received"
                          onAccept={handleAccept}
                          onReject={handleReject}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {sentRequests.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-zinc-500 uppercase tracking-wider mb-2">
                      {t("friends.sent", { count: sentRequests.length })}
                    </h3>
                    <div className="space-y-2">
                      {sentRequests.map((r) => (
                        <FriendRequestCard
                          key={r.friendshipId}
                          user={r}
                          type="sent"
                          onCancel={handleCancel}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {receivedRequests.length === 0 && sentRequests.length === 0 && (
                  <div className="text-center py-8">
                    <Bell className="w-10 h-10 text-zinc-300 dark:text-zinc-600 mx-auto mb-3" />
                    <p className="text-sm text-zinc-500">{t("friends.noRequests")}</p>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <UserSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onSendRequest={handleSendRequest}
        onAcceptRequest={handleAccept}
      />
    </>
  );
}
