"use client";

import { useState } from "react";
import {} from "lucide-react";
import { useTranslations } from "next-intl";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface RequestUser {
  friendshipId: string;
  id: string;
  username: string | null;
  name: string | null;
  image: string | null;
  level: number;
  title: string;
}

interface FriendRequestCardProps {
  user: RequestUser;
  type: "received" | "sent";
  onAccept?: (friendshipId: string) => Promise<void>;
  onReject?: (friendshipId: string) => Promise<void>;
  onCancel?: (friendshipId: string) => Promise<void>;
}

export function FriendRequestCard({ user, type, onAccept, onReject, onCancel }: FriendRequestCardProps) {
  const t = useTranslations("social");
  const [loading, setLoading] = useState<string | null>(null);

  const handleAction = async (action: string, fn?: (id: string) => Promise<void>) => {
    if (!fn) return;
    setLoading(action);
    try {
      await fn(user.friendshipId);
    } finally {
      setLoading(null);
    }
  };

  return (
    <div className="flex items-center gap-3 p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-surface-card">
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
        <p className="text-xs text-zinc-500 truncate">
          @{user.username} · {t("requestCard.level", { level: user.level })}
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {type === "received" && (
          <>
            <button
              onClick={() => handleAction("accept", onAccept)}
              disabled={loading !== null}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-primary-500 text-white hover:bg-primary-600 disabled:opacity-50 transition-colors"
            >
              {loading === "accept" ? <DotSpinner size="xs" /> : t("requestCard.accept")}
            </button>
            <button
              onClick={() => handleAction("reject", onReject)}
              disabled={loading !== null}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
            >
              {loading === "reject" ? <DotSpinner size="xs" /> : t("requestCard.reject")}
            </button>
          </>
        )}
        {type === "sent" && (
          <button
            onClick={() => handleAction("cancel", onCancel)}
            disabled={loading !== null}
            className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
          >
            {loading === "cancel" ? <DotSpinner size="xs" /> : t("requestCard.cancel")}
          </button>
        )}
      </div>
    </div>
  );
}
