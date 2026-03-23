import { prisma } from "./db";

const lastWriteMap = new Map<string, number>();
const DEBOUNCE_MS = 2 * 60 * 1000; // 2 minutes

export function touchLastSeen(userId: string): void {
  const now = Date.now();
  const lastWrite = lastWriteMap.get(userId) || 0;

  if (now - lastWrite < DEBOUNCE_MS) return;

  lastWriteMap.set(userId, now);

  prisma.user
    .update({
      where: { id: userId },
      data: { lastSeenAt: new Date() },
    })
    .catch(() => {
      lastWriteMap.delete(userId);
    });
}
