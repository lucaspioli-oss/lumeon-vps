"use client";

import { cn } from "@/lib/utils";

const EMOJIS = ["❤️", "😂", "👍", "🔥", "😮", "😢"];

interface ReactionPickerProps {
  messageId: string;
  currentUserId: string;
  existingReactions: { id: string; userId: string; emoji: string }[];
  onReact: (messageId: string, emoji: string) => void;
}

export function ReactionPicker({ messageId, currentUserId, existingReactions, onReact }: ReactionPickerProps) {
  const userReactions = new Set(
    existingReactions.filter((r) => r.userId === currentUserId).map((r) => r.emoji)
  );

  return (
    <div className="flex items-center gap-0.5 bg-white dark:bg-surface-elevated border border-zinc-200 dark:border-zinc-700 rounded-full px-2 py-1.5 shadow-lg">
      {EMOJIS.map((emoji) => (
        <button
          key={emoji}
          onClick={() => onReact(messageId, emoji)}
          className={cn(
            "w-9 h-9 lg:w-7 lg:h-7 rounded-full flex items-center justify-center text-base lg:text-sm hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors active:scale-110",
            userReactions.has(emoji) && "bg-primary-500/20 ring-1 ring-primary-500/40"
          )}
        >
          {emoji}
        </button>
      ))}
    </div>
  );
}
