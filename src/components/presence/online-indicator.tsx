"use client";

import { usePresence } from "@/contexts/presence-context";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";

/**
 * Bolinha de status posicionada no canto de um avatar. Verde = online agora
 * (presença realtime). Se não estiver online, não renderiza nada.
 */
export function OnlineDot({
  userId,
  className,
  size = 10,
}: {
  userId?: string | null;
  className?: string;
  size?: number;
}) {
  const { isOnline } = usePresence();
  const t = useTranslations("social");
  if (!isOnline(userId)) return null;
  return (
    <span
      className={cn(
        "absolute rounded-full bg-emerald-400 ring-2 ring-surface-card",
        className,
      )}
      style={{ width: size, height: size, boxShadow: "0 0 6px #34d39988" }}
      title={t("presence.onlineNow")}
      aria-label={t("presence.onlineNow")}
    />
  );
}
