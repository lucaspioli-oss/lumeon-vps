import { prisma } from "@/lib/db";

const ICON_MAP: Record<string, string> = {
  friend_request: "user-plus",
  friend_accepted: "user-check",
  level_up: "trophy",
  badge_unlocked: "award",
  streak_milestone: "flame",
  perfect_day: "sparkles",
};

interface CreateNotificationParams {
  userId: string;
  actorId?: string;
  type: string;
  title: string;
  body: string;
  icon?: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export async function createNotification({
  userId,
  actorId,
  type,
  title,
  body,
  icon,
  actionUrl,
  metadata,
}: CreateNotificationParams) {
  return prisma.inAppNotification.create({
    data: {
      userId,
      actorId,
      type,
      title,
      body,
      icon: icon ?? ICON_MAP[type] ?? "bell",
      actionUrl,
      metadata: metadata ?? undefined,
    },
  });
}
