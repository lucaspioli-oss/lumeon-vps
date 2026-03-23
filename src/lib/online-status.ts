export type OnlineStatus = "online" | "recent" | "offline";

export function getOnlineStatus(lastSeenAt: string | Date | null | undefined): OnlineStatus {
  if (!lastSeenAt) return "offline";
  const diff = Date.now() - new Date(lastSeenAt).getTime();
  if (diff < 5 * 60 * 1000) return "online"; // < 5 min
  if (diff < 30 * 60 * 1000) return "recent"; // < 30 min
  return "offline";
}

export function getOnlineLabel(lastSeenAt: string | Date | null | undefined): string {
  if (!lastSeenAt) return "offline";
  const diff = Date.now() - new Date(lastSeenAt).getTime();
  if (diff < 5 * 60 * 1000) return "online";
  const min = Math.floor(diff / 60000);
  if (min < 60) return `visto há ${min}min`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `visto há ${hr}h`;
  const days = Math.floor(hr / 24);
  if (days === 1) return "visto ontem";
  return `visto há ${days}d`;
}
