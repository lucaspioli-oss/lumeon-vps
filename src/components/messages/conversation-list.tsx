"use client";

import { useTranslations } from "next-intl";
import { MessageCircle } from "lucide-react";
import { ConversationItem } from "./conversation-item";
import type { ConversationPreview } from "@/app/messages/messages-client";

interface ConversationListProps {
  conversations: ConversationPreview[];
  activeId: string | null;
  onSelect: (id: string) => void;
  loading: boolean;
}

export function ConversationList({ conversations, activeId, onSelect, loading }: ConversationListProps) {
  const t = useTranslations("messages");
  if (loading) {
    return (
      <div className="p-3 space-y-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 p-3 rounded-xl animate-pulse">
            <div className="w-10 h-10 rounded-full bg-zinc-200 dark:bg-skeleton" />
            <div className="flex-1 space-y-2">
              <div className="h-3.5 w-24 rounded bg-zinc-200 dark:bg-skeleton" />
              <div className="h-3 w-40 rounded bg-zinc-200 dark:bg-skeleton" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center mb-4">
          <MessageCircle className="w-7 h-7 text-primary-400" />
        </div>
        <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200 mb-1">
          {t("list.emptyTitle")}
        </p>
        <p className="text-xs text-zinc-500">
          {t("list.emptyBody")}
        </p>
      </div>
    );
  }

  return (
    <div className="p-2 space-y-0.5">
      {conversations.map((conv) => (
        <ConversationItem
          key={conv.id}
          conversation={conv}
          active={conv.id === activeId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}
