"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useDateLocale } from "@/lib/hooks/use-date-locale";
import {
  Bell,
  UserPlus,
  UserCheck,
  Trophy,
  Award,
  Flame,
  Sparkles,
  Check,
} from "lucide-react";
import { formatDistanceToNowStrict } from "date-fns";

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  icon: string;
  actionUrl: string | null;
  read: boolean;
  createdAt: string;
  actor: { name: string | null; image: string | null; username: string | null } | null;
  metadata?: Record<string, string> | null;
}

const ICON_COMPONENTS: Record<string, typeof Bell> = {
  "user-plus": UserPlus,
  "user-check": UserCheck,
  trophy: Trophy,
  award: Award,
  flame: Flame,
  sparkles: Sparkles,
  bell: Bell,
};

function NotificationIcon({ icon }: { icon: string }) {
  const IconComp = ICON_COMPONENTS[icon] || Bell;
  return <IconComp className="w-4 h-4 flex-shrink-0" />;
}

export function NotificationBell() {
  const router = useRouter();
  const t = useTranslations("layout");
  const dateLocale = useDateLocale();
  const [unreadCount, setUnreadCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const shownBadgeIds = useRef<Set<string>>(new Set());

  // Poll unread count every 60s + auto-show badge modals + share with MessageBell
  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/unread-count");
      if (res.ok) {
        const data = await res.json();
        setUnreadCount(data.notifications ?? 0);

        // Broadcast to MessageBell so it doesn't need its own polling
        window.dispatchEvent(
          new CustomEvent("unread-counts-updated", {
            detail: { notifications: data.notifications ?? 0, messages: data.messages ?? 0 },
          })
        );

        // Auto-show badge modals for new unread badge notifications
        const unreadBadges = data.unreadBadges as Array<{ id: string; badgeId: string | null }> | undefined;
        if (unreadBadges?.length) {
          for (const b of unreadBadges) {
            if (b.badgeId && !shownBadgeIds.current.has(b.id)) {
              shownBadgeIds.current.add(b.id);
              window.dispatchEvent(
                new CustomEvent("badge-notification-click", {
                  detail: { badgeId: b.badgeId },
                })
              );
              // Mark as read so it doesn't show again
              fetch("/api/notifications", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: b.id }),
              }).catch(() => {});
            }
          }
        }
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 60_000);

    // Pause polling when tab is hidden, resume when visible
    const handleVisibility = () => {
      if (document.visibilityState === "visible") fetchUnreadCount();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [fetchUnreadCount]);

  // Fetch full list when dropdown opens
  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications?limit=20");
      if (res.ok) {
        const data = await res.json();
        setNotifications(data.notifications ?? []);
      }
    } catch {} finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) fetchNotifications();
  }, [isOpen, fetchNotifications]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    function handleMouseDown(e: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleMouseDown);
    return () => document.removeEventListener("mousedown", handleMouseDown);
  }, [isOpen]);

  const handleMarkAllRead = async () => {
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ all: true }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch {}
  };

  const handleClickItem = async (notif: Notification) => {
    if (!notif.read) {
      fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: notif.id }),
      }).catch(() => {});
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
      );
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    setIsOpen(false);
    if (notif.type === "badge_unlocked" && notif.metadata?.badgeId) {
      window.dispatchEvent(
        new CustomEvent("badge-notification-click", {
          detail: { badgeId: notif.metadata.badgeId },
        })
      );
      return;
    }
    if (notif.actionUrl) router.push(notif.actionUrl);
  };

  const formatTime = (dateStr: string) => {
    try {
      return formatDistanceToNowStrict(new Date(dateStr), {
        locale: dateLocale,
        addSuffix: false,
      });
    } catch {
      return "";
    }
  };

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => setIsOpen((v) => !v)}
        className="p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors relative min-w-[44px] min-h-[44px] flex items-center justify-center"
        title={t("notifications.title")}
        aria-label={t("notifications.ariaLabel", { count: unreadCount })}
      >
        <Bell className="w-5 h-5 text-zinc-500 dark:text-zinc-400" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-red-500 text-white text-[10px] font-bold px-1 leading-none">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          ref={dropdownRef}
          className="fixed top-[60px] left-4 right-4 sm:absolute sm:top-full sm:right-0 sm:left-auto sm:w-96 mt-2 max-h-[70vh] bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl shadow-2xl z-50 flex flex-col animate-in slide-in-from-top-2 duration-200 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex-shrink-0">
            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t("notifications.title")}
            </span>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs text-primary-500 hover:text-primary-400 font-medium transition-colors"
              >
                {t("notifications.markAllRead")}
              </button>
            )}
          </div>

          {/* Notification list */}
          <div className="overflow-y-auto flex-1">
            {loading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-start gap-3 animate-pulse">
                    <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-700 flex-shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 bg-zinc-200 dark:bg-zinc-700 rounded w-3/4" />
                      <div className="h-3 bg-zinc-200 dark:bg-zinc-700 rounded w-1/2" />
                    </div>
                  </div>
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-4">
                <Bell className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mb-2" />
                <span className="text-sm text-zinc-400 dark:text-zinc-500">
                  {t("notifications.empty")}
                </span>
              </div>
            ) : (
              notifications.map((notif) => (
                <button
                  key={notif.id}
                  onClick={() => handleClickItem(notif)}
                  className={`flex items-start gap-3 px-4 py-3 w-full text-left hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors ${
                    !notif.read ? "bg-primary-50/50 dark:bg-primary-900/10" : ""
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                      !notif.read
                        ? "bg-primary-500/15 text-primary-500"
                        : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500"
                    }`}
                  >
                    <NotificationIcon icon={notif.icon} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`text-sm leading-snug ${
                        !notif.read
                          ? "text-zinc-900 dark:text-zinc-100 font-medium"
                          : "text-zinc-600 dark:text-zinc-400"
                      }`}
                    >
                      {notif.body}
                    </p>
                    <span className="text-xs text-zinc-400 dark:text-zinc-500 mt-0.5 block">
                      {formatTime(notif.createdAt)}
                    </span>
                  </div>
                  {!notif.read && (
                    <div className="w-2 h-2 rounded-full bg-primary-500 flex-shrink-0 mt-2" />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
