"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/utils";
import { Gift, Coins, Star, Check } from "lucide-react";

const RARITY_CONFIG: Record<string, { label: string; border: string; badge: string; text: string; glow: string }> = {
  common:    { label: "Comum",     border: "border-zinc-500/50",   badge: "bg-zinc-700 text-zinc-300",        text: "text-zinc-400",   glow: "" },
  rare:      { label: "Raro",      border: "border-blue-500/60",   badge: "bg-blue-500/20 text-blue-300",     text: "text-blue-400",   glow: "shadow-[0_0_10px_rgba(59,130,246,0.3)]" },
  epic:      { label: "Épico",     border: "border-violet-500/60", badge: "bg-violet-500/20 text-violet-300", text: "text-violet-400", glow: "shadow-[0_0_10px_rgba(139,92,246,0.3)]" },
  legendary: { label: "Lendário",  border: "border-amber-500/60",  badge: "bg-amber-500/20 text-amber-300",   text: "text-amber-400",  glow: "shadow-[0_0_14px_rgba(245,158,11,0.4)]" },
  exclusive: { label: "Exclusivo", border: "border-pink-500/60",   badge: "bg-pink-500/20 text-pink-300",     text: "text-pink-400",   glow: "shadow-[0_0_14px_rgba(236,72,153,0.4)]" },
};

export interface GiftItem {
  id: string;
  name: string;
  rarity: string;
  thumbnailUrl: string | null;
  type: "room" | "character";
}

interface GiftModalProps {
  recipientName: string;
  coins: number;
  message?: string | null;
  rooms: GiftItem[];
  characters: GiftItem[];
  onClaim: (selectedRoomId: string, selectedCharId: string) => Promise<void>;
}

function ItemCard({ item, selected, onToggle }: { item: GiftItem; selected: boolean; onToggle: () => void }) {
  const rarity = RARITY_CONFIG[item.rarity] ?? RARITY_CONFIG.common;
  const isVideo = item.thumbnailUrl && (item.thumbnailUrl.includes(".mp4"));

  return (
    <button
      onClick={onToggle}
      className={cn(
        "relative rounded-xl border-2 overflow-hidden transition-all duration-200 flex-shrink-0 w-[88px]",
        selected
          ? "border-violet-500 scale-[1.04] " + rarity.glow
          : "border-zinc-700/60 hover:border-zinc-500/60 active:scale-95",
      )}
    >
      <div className="aspect-square bg-zinc-800/80 relative">
        {item.thumbnailUrl && isVideo ? (
          <video src={item.thumbnailUrl} autoPlay loop muted playsInline className="w-full h-full object-cover" />
        ) : item.thumbnailUrl ? (
          <img src={item.thumbnailUrl} alt={item.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-2xl">
            {item.type === "room" ? "🏠" : "🧍"}
          </div>
        )}
        {selected && (
          <div className="absolute inset-0 bg-violet-500/25 flex items-center justify-center">
            <div className="w-6 h-6 rounded-full bg-violet-500 flex items-center justify-center shadow-lg">
              <Check className="w-3.5 h-3.5 text-white" />
            </div>
          </div>
        )}
      </div>
      <div className="px-1.5 py-1.5 bg-zinc-900/90">
        <p className="text-[10px] font-medium text-zinc-200 truncate leading-tight">{item.name}</p>
        <span className={cn("text-[9px] font-semibold", rarity.text)}>{rarity.label}</span>
      </div>
    </button>
  );
}

export function GiftModal({ recipientName, coins, message, rooms, characters, onClaim }: GiftModalProps) {
  const t = useTranslations("gift");
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [selectedChar, setSelectedChar] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const firstName = recipientName.split(" ")[0];
  const needsRoom = rooms.length > 0;
  const needsChar = characters.length > 0;
  const canClaim = (!needsRoom || !!selectedRoom) && (!needsChar || !!selectedChar);

  const handleClaim = async () => {
    if (!canClaim) return;
    setLoading(true);
    try {
      await onClaim(selectedRoom ?? "", selectedChar ?? "");
      setDone(true);
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
        <div className="flex flex-col items-center gap-4 text-center animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 rounded-full bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center">
            <Check className="w-10 h-10 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-bold text-zinc-100">{t("received")}</h2>
          <p className="text-zinc-400">{t("enjoy")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-md p-0 sm:p-4">
      <div className="relative w-full max-w-lg bg-surface-card border border-zinc-700/60 rounded-t-3xl sm:rounded-2xl overflow-hidden animate-in slide-in-from-bottom-6 sm:zoom-in-95 duration-400">

        {/* Top glow bar */}
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />

        {/* Header */}
        <div className="relative px-6 pt-6 pb-4 text-center bg-gradient-to-b from-amber-500/8 to-transparent">
          <div className="flex justify-center mb-3">
            <div className="relative">
              <div className="absolute inset-0 rounded-full bg-amber-400/20 blur-xl scale-150" />
              <div className="relative w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400/20 to-amber-600/10 border border-amber-400/30 flex items-center justify-center shadow-[0_0_20px_rgba(251,191,36,0.2)]">
                <Gift className="w-7 h-7 text-amber-400" />
              </div>
            </div>
          </div>

          <h2 className="text-lg font-bold text-zinc-100 mb-0.5">
            {t("specialGift", { name: firstName })}
          </h2>
          {message && <p className="text-xs text-zinc-400 mb-2 italic">"{message}"</p>}

          {coins > 0 && (
            <div className="flex justify-center">
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-500/15 border border-yellow-500/30">
                <Coins className="w-3.5 h-3.5 text-yellow-400" />
                <span className="text-sm font-bold text-yellow-300">{t("coins", { count: coins })}</span>
              </div>
            </div>
          )}
        </div>

        {/* Selection sections */}
        <div className="px-4 pb-4 space-y-4">

          {/* Rooms */}
          {needsRoom && (
            <div>
              <div className="flex items-center justify-between mb-2 px-0.5">
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide flex items-center gap-1.5">
                  <span>🏠</span> {t("chooseRoom")}
                </p>
                {selectedRoom && (
                  <span className="text-[10px] text-violet-400 font-medium">
                    ✓ {rooms.find(r => r.id === selectedRoom)?.name}
                  </span>
                )}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {rooms.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    selected={selectedRoom === item.id}
                    onToggle={() => setSelectedRoom(selectedRoom === item.id ? null : item.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Divider only when both sections exist */}
          {needsRoom && needsChar && <div className="border-t border-zinc-800/60" />}

          {/* Characters */}
          {needsChar && (
            <div>
              <div className="flex items-center justify-between mb-2 px-0.5">
                <p className="text-xs font-semibold text-zinc-400 uppercase tracking-wide flex items-center gap-1.5">
                  <span>🧍</span> {t("chooseCharacter")}
                </p>
                {selectedChar && (
                  <span className="text-[10px] text-violet-400 font-medium">
                    ✓ {characters.find(c => c.id === selectedChar)?.name}
                  </span>
                )}
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
                {characters.map((item) => (
                  <ItemCard
                    key={item.id}
                    item={item}
                    selected={selectedChar === item.id}
                    onToggle={() => setSelectedChar(selectedChar === item.id ? null : item.id)}
                  />
                ))}
              </div>
            </div>
          )}

          {/* CTA */}
          <button
            onClick={handleClaim}
            disabled={!canClaim || loading}
            className={cn(
              "w-full py-3.5 rounded-xl font-semibold text-sm transition-all duration-200",
              canClaim && !loading
                ? "bg-gradient-to-r from-amber-500 to-amber-400 text-black shadow-[0_0_20px_rgba(251,191,36,0.25)] hover:shadow-[0_0_28px_rgba(251,191,36,0.4)] hover:scale-[1.01]"
                : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
            )}
          >
            {loading ? t("processing") : needsRoom && !selectedRoom && needsChar && !selectedChar
              ? t("selectBoth")
              : needsRoom && !selectedRoom
              ? t("selectRoom")
              : needsChar && !selectedChar
              ? t("selectCharacter")
              : t("accept")}
          </button>
        </div>
      </div>
    </div>
  );
}
