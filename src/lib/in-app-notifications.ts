import { prisma } from "@/lib/db";
import { sendPushToUser } from "@/lib/push";

const ICON_MAP: Record<string, string> = {
  friend_request: "user-plus",
  friend_accepted: "user-check",
  level_up: "trophy",
  badge_unlocked: "award",
  streak_milestone: "flame",
  perfect_day: "sparkles",
  winback: "heart",
};

interface CreateNotificationParams {
  userId: string;
  actorId?: string;
  type: string;
  title: string;
  body: string;
  icon?: string;
  actionUrl?: string | null;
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
  const created = await prisma.inAppNotification.create({
    data: {
      userId,
      actorId,
      type,
      title,
      body,
      icon: icon ?? ICON_MAP[type] ?? "bell",
      actionUrl: actionUrl ?? undefined,
      metadata: metadata ?? undefined,
    },
  });

  // Dispatch de push fire-and-forget. Settings pode não existir (usuários antigos);
  // nesse caso o default é enviar — mesma semântica do default true da coluna.
  void (async () => {
    const settings = await prisma.settings.findUnique({
      where: { userId },
      select: { pushEnabled: true },
    });
    if (settings && settings.pushEnabled === false) return;

    // FCM `data` só aceita string em todos os valores — achatamos via String().
    const flatMetadata = metadata
      ? Object.fromEntries(
          Object.entries(metadata).map(([k, v]) => [k, v == null ? "" : String(v)])
        )
      : {};

    await sendPushToUser(userId, {
      title,
      body,
      data: {
        type,
        actionUrl: actionUrl ?? "",
        notifId: created.id,
        ...flatMetadata,
      },
    });
  })().catch(() => {});

  return created;
}
