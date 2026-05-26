"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Castle, Sparkles, Eye } from "lucide-react";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG } from "@/lib/constants";
import { useTab } from "@/contexts/tab-context";
import type { RoomRarity } from "@/types";

interface RoomData {
  templateName: string;
  previewUrl: string;
  thumbnailUrl: string | null;
  rarity: string;
  renderUrl: string | null;
  characterName: string | null;
}

interface RoomWidgetProps {
  prefetchedRoom?: RoomData | null;
  prefetchedHasRoom?: boolean;
}

export function RoomWidget({ prefetchedRoom, prefetchedHasRoom }: RoomWidgetProps = {}) {
  const t = useTranslations("dashboard");
  const { setActiveTab } = useTab();
  const hasPrefetch = prefetchedHasRoom !== undefined;
  const [room, setRoom] = useState<RoomData | null>(prefetchedRoom ?? null);
  const [hasRoom, setHasRoom] = useState(prefetchedHasRoom ?? false);
  const [loading, setLoading] = useState(!hasPrefetch);

  // Only self-fetch if no prefetched data was provided
  useEffect(() => {
    if (hasPrefetch) return;
    const fetchRoom = async () => {
      try {
        const res = await fetch("/api/room");
        if (res.ok) {
          const data = await res.json();
          setHasRoom(data.hasRoom);
          if (data.room) {
            setRoom({
              templateName: data.room.templateName,
              previewUrl: data.room.previewUrl,
              thumbnailUrl: data.room.thumbnailUrl,
              rarity: data.room.rarity,
              renderUrl: data.room.renderUrl || null,
              characterName: data.room.characterName || null,
            });
          }
        }
      } catch {
        // silent
      } finally {
        setLoading(false);
      }
    };
    fetchRoom();
  }, [hasPrefetch]);

  // Sync from props when parent re-fetches
  useEffect(() => {
    if (!hasPrefetch) return;
    setRoom(prefetchedRoom ?? null);
    setHasRoom(prefetchedHasRoom ?? false);
  }, [hasPrefetch, prefetchedRoom, prefetchedHasRoom]);

  if (loading) return null;

  const config = room ? ROOM_RARITY_CONFIG[room.rarity as RoomRarity] : null;
  const displayUrl = room?.renderUrl || room?.previewUrl;
  const urlPath = displayUrl?.split("?")[0];
  const isVideo = urlPath?.endsWith(".mp4");
  const isAnimated = urlPath?.endsWith(".html");
  const isLegendaryPlus = room?.rarity === "legendary" || room?.rarity === "exclusive";

  if (hasRoom && room) {
    return (
      <div className="w-full flex justify-center">
        <div
          onClick={() => setActiveTab("room")}
          className={cn(
            "w-full max-w-[520px] cursor-pointer rounded-2xl overflow-hidden transition-all duration-300",
            "hover:scale-[1.01] active:scale-[0.99]",
            "border-2",
            config?.colors.border,
            config?.colors.glowIntense,
            isLegendaryPlus && "room-shine-sweep",
          )}
        >
          {/* Rarity accent line */}
          <div className={cn(
            "h-[2px] w-full bg-gradient-to-r from-transparent to-transparent",
            config?.colors.accentLine,
          )} />

          {/* Room preview — square 1:1 */}
          <div className="relative w-full aspect-square bg-surface-base">
            {isVideo ? (
              <video
                src={displayUrl}
                autoPlay
                muted
                loop
                playsInline
                className="w-full h-full absolute inset-0 object-cover"
              />
            ) : isAnimated ? (
              <iframe
                src={displayUrl!}
                title={room.templateName}
                className="w-full h-full absolute inset-0 border-0 pointer-events-none"
                scrolling="no"
              />
            ) : (
              <img
                src={displayUrl}
                alt={room.templateName}
                className="w-full h-full absolute inset-0 object-cover"
              />
            )}

            {/* Dark gradient bottom */}
            <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0B0F1A] via-[#0B0F1A]/70 to-transparent pointer-events-none" />

            {/* Rarity badge */}
            {config && (
              <span className={cn(
                "absolute top-3 right-3 px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full border backdrop-blur-md z-10",
                config.colors.badge
              )}>
                {config.label}
              </span>
            )}

            {/* Info overlay bottom */}
            <div className="absolute inset-x-0 bottom-0 px-4 py-3 flex items-end justify-between z-10">
              <div className="flex items-center gap-3 min-w-0">
                <div className={cn(
                  "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 backdrop-blur-md border border-white/10",
                  config?.colors.bg || "bg-primary-500/10"
                )}>
                  <Castle className={cn("w-4 h-4", config?.colors.text || "text-primary-400")} />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider text-zinc-400 font-medium">{t("room.myRoom")}</p>
                  <p className="text-sm font-bold text-zinc-100 truncate">
                    {room.characterName ? `${room.characterName} — ${room.templateName}` : room.templateName}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/10 text-zinc-300 hover:text-white hover:bg-white/15 transition-colors flex-shrink-0">
                <Eye className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold">{t("room.view")}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // No room - CTA
  return (
    <div className="w-full flex justify-center">
      <div
        onClick={() => setActiveTab("room")}
        className={cn(
          "w-full max-w-[520px] cursor-pointer rounded-2xl overflow-hidden transition-all duration-300",
          "hover:scale-[1.01] active:scale-[0.99]",
          "border border-primary-500/20",
          "bg-gradient-to-r from-primary-500/10 via-surface-card to-primary-500/5"
        )}
      >
        <div className="h-[2px] w-full bg-gradient-to-r from-transparent via-primary-400/60 to-transparent" />
        <div className="px-6 py-5 flex items-center gap-5">
          <div className="relative flex-shrink-0">
            <div className="w-14 h-14 rounded-2xl bg-primary-500/15 border border-primary-500/25 flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-primary-400" />
            </div>
            <div className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-primary-400 animate-pulse" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-base font-bold text-zinc-100">{t("room.chooseRoom")}</p>
            <p className="text-xs text-zinc-500 mt-0.5">{t("room.chooseRoomSubtitle")}</p>
          </div>
          <span className="px-4 py-2 text-xs font-bold rounded-full bg-primary-500/20 text-primary-300 border border-primary-500/30 uppercase tracking-wider flex-shrink-0">
            {t("room.explore")}
          </span>
        </div>
      </div>
    </div>
  );
}
