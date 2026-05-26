"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";

export function MessageBell() {
  const router = useRouter();
  const t = useTranslations("layout");
  const [messageCount, setMessageCount] = useState(0);

  // Initial fetch on mount
  const fetchCount = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/unread-count");
      if (res.ok) {
        const data = await res.json();
        setMessageCount(data.messages ?? 0);
      }
    } catch {}
  }, []);

  useEffect(() => {
    fetchCount();

    // Listen to NotificationBell's shared polling instead of polling independently
    const handleUpdate = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      setMessageCount(detail?.messages ?? 0);
    };
    window.addEventListener("unread-counts-updated", handleUpdate);
    return () => window.removeEventListener("unread-counts-updated", handleUpdate);
  }, [fetchCount]);

  return (
    <button
      onClick={() => router.push("/messages")}
      className="p-2.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors relative min-w-[44px] min-h-[44px] flex items-center justify-center"
      title={t("messages.title")}
      aria-label={t("messages.ariaLabel", { count: messageCount })}
    >
      <MessageCircle className="w-5 h-5 text-zinc-500 dark:text-zinc-400" />
      {messageCount > 0 && (
        <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-blue-500 text-white text-[10px] font-bold px-1 leading-none">
          {messageCount > 99 ? "99+" : messageCount}
        </span>
      )}
    </button>
  );
}
