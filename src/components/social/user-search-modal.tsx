"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { X, Search, UserPlus, Check, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface SearchResult {
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
  friendshipStatus: "none" | "friends" | "pending_sent" | "pending_received";
  friendshipId: string | null;
}

interface UserSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSendRequest: (username: string) => Promise<void>;
  onAcceptRequest: (friendshipId: string) => Promise<void>;
}

export function UserSearchModal({ isOpen, onClose, onSendRequest, onAcceptRequest }: UserSearchModalProps) {
  const t = useTranslations("social");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      setQuery("");
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (query.length < 1) {
      setResults([]);
      return;
    }

    setLoading(true);
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/friends/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults(data.results || []);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [query]);

  const handleSendRequest = async (username: string, idx: number) => {
    setActionLoading(`send-${idx}`);
    try {
      await onSendRequest(username);
      setResults((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, friendshipStatus: "pending_sent" as const } : r))
      );
    } finally {
      setActionLoading(null);
    }
  };

  const handleAccept = async (friendshipId: string, idx: number) => {
    setActionLoading(`accept-${idx}`);
    try {
      await onAcceptRequest(friendshipId);
      setResults((prev) =>
        prev.map((r, i) => (i === idx ? { ...r, friendshipStatus: "friends" as const } : r))
      );
    } finally {
      setActionLoading(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-md max-h-[80vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">{t("searchModal.title")}</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Search input */}
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder={t("searchModal.placeholder")}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
            />
            {loading && (
              <DotSpinner size="sm" className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400" />
            )}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {query.length >= 1 && !loading && results.length === 0 && (
            <p className="text-center text-sm text-zinc-500 py-8">
              {t("searchModal.noResults")}
            </p>
          )}

          {query.length < 1 && (
            <p className="text-center text-sm text-zinc-500 py-8">
              {t("searchModal.prompt")}
            </p>
          )}

          {results.map((user, idx) => (
            <div
              key={user.id}
              className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800"
            >
              <button
                onClick={() => { onClose(); router.push(`/u/${user.username}`); }}
                className="flex items-center gap-3 flex-1 min-w-0 text-left cursor-pointer hover:opacity-80 transition-opacity"
              >
                <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-zinc-700 flex items-center justify-center flex-shrink-0 overflow-hidden">
                  {user.image ? (
                    <img src={user.image} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-sm font-bold text-zinc-500">
                      {(user.name || "?").charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100 truncate">
                    {user.name || t("fallbackUser")}
                  </p>
                  <p className="text-xs text-zinc-500">
                    @{user.username} · {t("searchModal.level", { level: user.level })}
                  </p>
                </div>
              </button>

              <div className="flex-shrink-0">
                {user.friendshipStatus === "none" && (
                  <button
                    onClick={() => handleSendRequest(user.username!, idx)}
                    disabled={actionLoading !== null}
                    className="px-4 py-2.5 rounded-lg text-xs font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors flex items-center gap-1.5"
                  >
                    {actionLoading === `send-${idx}` ? (
                      <DotSpinner size="xs" />
                    ) : (
                      <UserPlus className="w-3 h-3" />
                    )}
                    {t("searchModal.add")}
                  </button>
                )}
                {user.friendshipStatus === "pending_sent" && (
                  <span className="px-4 py-2.5 rounded-lg text-xs font-medium text-zinc-500 bg-zinc-100 dark:bg-zinc-800 flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />
                    {t("searchModal.pending")}
                  </span>
                )}
                {user.friendshipStatus === "pending_received" && (
                  <button
                    onClick={() => handleAccept(user.friendshipId!, idx)}
                    disabled={actionLoading !== null}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors"
                  >
                    {actionLoading === `accept-${idx}` ? (
                      <DotSpinner size="xs" />
                    ) : (
                      t("searchModal.accept")
                    )}
                  </button>
                )}
                {user.friendshipStatus === "friends" && (
                  <span className="px-3 py-1.5 rounded-lg text-xs font-medium text-green-600 bg-green-500/10 flex items-center gap-1.5">
                    <Check className="w-3 h-3" />
                    {t("searchModal.friends")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
