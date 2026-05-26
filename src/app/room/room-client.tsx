"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslations } from "next-intl";
import { Castle, Coins, Users, AlertTriangle, RefreshCw, Sparkles, Clock } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { cn } from "@/lib/utils";
import { ROOM_RARITY_CONFIG, ROOM_RARITY_ORDER, CHARACTER_RARITY_ORDER } from "@/lib/constants";
import { RoomTemplateCard } from "@/components/room/room-template-card";
import { CharacterTemplateCard } from "@/components/room/character-template-card";
import { TemplateDetailModal } from "@/components/room/template-detail-modal";
import { CharacterDetailModal } from "@/components/room/character-detail-modal";
import { FirstRoomModal } from "@/components/room/first-room-modal";
import { FirstCharacterModal } from "@/components/room/first-character-modal";
import { ComingSoonCard } from "@/components/room/coming-soon-card";
import type { RoomRarity } from "@/types";

interface ShopTemplate {
  id: string;
  name: string;
  description: string | null;
  rarity: string;
  priceCoins: number;
  requiredLevel: number;
  previewUrl: string;
  thumbnailUrl: string | null;
  featured: boolean;
  sortOrder: number;
  owned: boolean;
  isActive: boolean;
}

interface ShopCharacter {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  rarity: string;
  priceCoins: number;
  requiredLevel: number;
  previewUrl: string;
  thumbnailUrl: string | null;
  isStarter: boolean;
  starterGender: string | null;
  featured: boolean;
  sortOrder: number;
  owned: boolean;
  isActive: boolean;
}

interface ActiveRoom {
  templateId: string;
  templateName: string;
  description: string | null;
  rarity: string;
  priceCoins: number;
  previewUrl: string;
  thumbnailUrl: string | null;
  characterId: string | null;
  characterName: string | null;
  renderUrl: string | null;
  renderStatus: string | null;
}

type RoomTranslator = ReturnType<typeof useTranslations<"room">>;

const STAGE_CONFIG: Record<string, { labelKey: string; pct: number }> = {
  gpu_starting:    { labelKey: "render.stageGpuStarting",    pct: 5 },
  installing_deps: { labelKey: "render.stageInstallingDeps", pct: 15 },
  uploading:       { labelKey: "render.stageUploading",      pct: 25 },
  rendering:       { labelKey: "render.stageRendering",      pct: 30 }, // 30-90% based on frames
  encoding:        { labelKey: "render.stageEncoding",       pct: 92 },
  downloading:     { labelKey: "render.stageDownloading",    pct: 96 },
};

function getStageProgress(t: RoomTranslator, stage: string | null, currentFrame: number, totalFrames: number): { label: string; pct: number } {
  if (!stage) return { label: t("render.starting"), pct: 2 };

  const config = STAGE_CONFIG[stage];
  if (!config) return { label: t("render.processing"), pct: 50 };

  if (stage === "rendering" && totalFrames > 0 && currentFrame > 0) {
    const renderPct = 30 + (currentFrame / totalFrames) * 60; // 30% to 90%
    return { label: t("render.frame", { current: currentFrame, total: totalFrames }), pct: Math.min(90, renderPct) };
  }

  return { label: t(config.labelKey), pct: config.pct };
}

function formatTimeRemaining(t: RoomTranslator, progress: { currentFrame: number; totalFrames: number; estimatedDurationSec: number }): string {
  if (!progress.totalFrames) return "";
  if (!progress.currentFrame || progress.currentFrame === 0) {
    const totalMin = Math.ceil(progress.estimatedDurationSec / 60);
    return t("render.timeMinutes", { minutes: totalMin });
  }
  const framesLeft = progress.totalFrames - progress.currentFrame;
  const secPerFrame = progress.estimatedDurationSec / progress.totalFrames;
  const secsLeft = Math.ceil(framesLeft * secPerFrame);
  if (secsLeft < 60) return t("render.timeSeconds", { seconds: secsLeft });
  return t("render.timeMinutes", { minutes: Math.ceil(secsLeft / 60) });
}

export default function RoomClient() {
  const t = useTranslations("room");
  const [loading, setLoading] = useState(true);
  const [hasRoom, setHasRoom] = useState(false);
  const [hasCharacter, setHasCharacter] = useState(false);
  const [activeRoom, setActiveRoom] = useState<ActiveRoom | null>(null);
  const [templates, setTemplates] = useState<ShopTemplate[]>([]);
  const [characters, setCharacters] = useState<ShopCharacter[]>([]);
  const [coins, setCoins] = useState(0);
  const [userLevel, setUserLevel] = useState(1);
  const [detailTarget, setDetailTarget] = useState<ShopTemplate | null>(null);
  const [detailCharacter, setDetailCharacter] = useState<ShopCharacter | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [renderProgress, setRenderProgress] = useState<{
    stage: string | null;
    currentFrame: number;
    totalFrames: number;
    estimatedDurationSec: number;
  } | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [roomRes, shopRes] = await Promise.all([
        fetch("/api/room"),
        fetch("/api/shop"),
      ]);

      if (roomRes.ok) {
        const roomData = await roomRes.json();
        setHasRoom(roomData.hasRoom);
        setHasCharacter(roomData.hasCharacter ?? false);
        setActiveRoom(roomData.room);

        // Restore progress state if render is in progress (user came back to page)
        const room = roomData.room;
        if (room && (room.renderStatus === "rendering" || room.renderStatus === "pending")) {
          setRenderProgress({
            stage: room.renderStage || null,
            currentFrame: room.renderCurrentFrame || 0,
            totalFrames: room.renderTotalFrames || 0,
            estimatedDurationSec: room.renderEstimatedSec || 0,
          });
        }

        console.log("[Room] Dados carregados:", {
          hasRoom: roomData.hasRoom,
          hasCharacter: roomData.hasCharacter,
          template: room?.templateName,
          character: room?.characterName,
          renderStatus: room?.renderStatus,
          renderStage: room?.renderStage,
          renderUrl: room?.renderUrl,
        });
      }

      if (shopRes.ok) {
        const shopData = await shopRes.json();
        setTemplates(shopData.templates);
        setCharacters(shopData.characters ?? []);
        setCoins(shopData.coins);
        setUserLevel(shopData.userLevel ?? 1);
        if (!hasRoom) setHasRoom(shopData.hasRoom);
        if (!hasCharacter) setHasCharacter(shopData.hasCharacter ?? false);
      }
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, [hasRoom, hasCharacter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);


  // Render polling with F12 logs + 25min timeout
  useEffect(() => {
    const status = activeRoom?.renderStatus;
    if (status === "pending" || status === "rendering") {
      console.log(`[Render] Polling iniciado — status: ${status}`);
      let pollCount = 0;
      const maxPolls = 300; // 300 × 5s = 25 min timeout
      pollRef.current = setInterval(async () => {
        if (!activeRoom?.templateId || !activeRoom?.characterId) return;
        pollCount++;

        // Client-side timeout
        if (pollCount > maxPolls) {
          console.warn(`[Render] Timeout após ${maxPolls * 5}s de polling`);
          setRenderProgress(null);
          setActiveRoom((prev) => prev ? { ...prev, renderStatus: "failed" } : prev);
          if (pollRef.current) clearInterval(pollRef.current);
          return;
        }

        try {
          const res = await fetch(
            `/api/room/render/status?templateId=${activeRoom.templateId}&characterId=${activeRoom.characterId}`
          );
          if (res.ok) {
            const data = await res.json();
            console.log(`[Render] Poll #${pollCount} — status: ${data.status} | stage: ${data.stage} | frame: ${data.currentFrame}/${data.totalFrames}${data.errorMessage ? ` | erro: ${data.errorMessage}` : ""}${data.outputUrl ? ` | url: ${data.outputUrl}` : ""}`);

            // Update progress state
            if (data.status === "rendering" || data.status === "pending") {
              setRenderProgress({
                stage: data.stage || null,
                currentFrame: data.currentFrame || 0,
                totalFrames: data.totalFrames || 0,
                estimatedDurationSec: data.estimatedDurationSec || 0,
              });
            }

            if (data.status === "completed" && data.outputUrl) {
              console.log(`[Render] ✓ Render concluído! URL: ${data.outputUrl}`);
              setRenderProgress(null);
              setActiveRoom((prev) => prev ? { ...prev, renderUrl: data.outputUrl, renderStatus: "completed" } : prev);
              if (pollRef.current) clearInterval(pollRef.current);
            } else if (data.status === "failed") {
              console.log(`[Render] ✗ Render falhou: ${data.errorMessage || "erro desconhecido"}`);
              setRenderProgress(null);
              setActiveRoom((prev) => prev ? { ...prev, renderStatus: "failed" } : prev);
              if (pollRef.current) clearInterval(pollRef.current);
            }
          }
        } catch (err) {
          console.warn("[Render] Erro no polling:", err);
        }
      }, 5000);
    }
    return () => {
      if (pollRef.current) {
        console.log("[Render] Polling parado");
        clearInterval(pollRef.current);
      }
    };
  }, [activeRoom?.renderStatus, activeRoom?.templateId, activeRoom?.characterId]);

  const handleClaimFreeCharacter = async (characterId: string) => {
    const res = await fetch("/api/shop/claim-free-character", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ characterId }),
    });
    if (res.ok) await fetchData();
  };

  const handleClaimFree = async (templateId: string) => {
    const res = await fetch("/api/shop/claim-free", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ templateId }),
    });
    if (res.ok) await fetchData();
  };

  const handlePurchase = async () => {
    if (!detailTarget) return;
    setPurchasing(true);
    try {
      const res = await fetch("/api/shop/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: detailTarget.id }),
      });
      if (res.ok) {
        const data = await res.json();
        setCoins(data.remainingCoins);
        setDetailTarget(null);
        await fetchData();
      }
    } catch {
      // silent
    } finally {
      setPurchasing(false);
    }
  };

  const handlePurchaseCharacter = async () => {
    if (!detailCharacter) return;
    console.log(`[Shop] Comprando personagem: ${detailCharacter.name} (${detailCharacter.id})`);
    setPurchasing(true);
    try {
      const res = await fetch("/api/shop/purchase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId: detailCharacter.id }),
      });
      if (res.ok) {
        const data = await res.json();
        console.log(`[Shop] Compra OK! ${data.character.name} — moedas restantes: ${data.remainingCoins}`);
        setCoins(data.remainingCoins);
        setDetailCharacter(null);
        await fetchData();
      } else {
        const err = await res.json();
        console.error("[Shop] Erro na compra:", err.error);
      }
    } catch {
      // silent
    } finally {
      setPurchasing(false);
    }
  };

  const handleSelect = async (templateId: string) => {
    console.log(`[Room] Equipando quarto: ${templateId}`);
    // Stop old polling before switching
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    setRenderProgress(null);
    setRenderError(null);
    try {
      const res = await fetch("/api/room/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId }),
      });
      if (res.ok) {
        const data = await res.json();
        console.log("[Room] Quarto equipado:", data.room);
        setDetailTarget(null);
        await fetchData();
      }
    } catch {
      // silent
    }
  };

  const handleSelectCharacter = async (characterId: string) => {
    console.log(`[Room] Equipando personagem: ${characterId}`);
    // Stop old polling before switching
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    setRenderProgress(null);
    setRenderError(null);
    try {
      const res = await fetch("/api/room/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ characterId }),
      });
      if (res.ok) {
        const data = await res.json();
        console.log("[Room] Personagem equipado:", data.room);
        setDetailCharacter(null);
        await fetchData();
      }
    } catch {
      // silent
    }
  };

  const [renderError, setRenderError] = useState<string | null>(null);
  const [shopTab, setShopTab] = useState<"mine" | "characters" | "rooms">("mine");

  const handleRetryRender = async () => {
    if (!activeRoom?.templateId || !activeRoom?.characterId) return;
    setRenderError(null);
    console.log(`[Render] Disparando render: template=${activeRoom.templateId}, character=${activeRoom.characterId}`);
    try {
      const res = await fetch("/api/room/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: activeRoom.templateId,
          characterId: activeRoom.characterId,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        console.log(`[Render] Render disparado — renderId: ${data.renderId}, status: ${data.status}`);
        if (data.status === "completed" && data.outputUrl) {
          // Already cached — show immediately
          setActiveRoom((prev) => prev ? { ...prev, renderUrl: data.outputUrl, renderStatus: "completed" } : prev);
        } else {
          setActiveRoom((prev) => prev ? { ...prev, renderStatus: "rendering" } : prev);
        }
      } else {
        console.error(`[Render] Erro ao disparar render:`, data.error);
        setRenderError(data.error || t("render.startError"));
        // Clear error after 5s
        setTimeout(() => setRenderError(null), 5000);
      }
    } catch (err) {
      console.error("[Render] Erro de rede ao disparar render:", err);
      setRenderError(t("render.connectionError"));
      setTimeout(() => setRenderError(null), 5000);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <DotSpinner size="lg" />
      </div>
    );
  }

  // Onboarding modals — only for first-time users who have NEVER purchased anything
  const hasAnyCharacterPurchase = characters.some((c) => c.owned);
  const hasAnyRoomPurchase = templates.some((t) => t.owned);

  if (!hasAnyCharacterPurchase && characters.length > 0) {
    const starters = characters
      .filter((c) => c.isStarter)
      .map((c) => ({ id: c.id, name: c.name, previewUrl: c.previewUrl, starterGender: c.starterGender }));
    if (starters.length > 0) {
      return <FirstCharacterModal characters={starters} onClaim={handleClaimFreeCharacter} />;
    }
  }

  if (!hasAnyRoomPurchase) {
    const commonTemplates = templates
      .filter((t) => t.rarity === "common")
      .map((t) => ({ id: t.id, name: t.name, previewUrl: t.previewUrl, thumbnailUrl: t.thumbnailUrl }));
    return <FirstRoomModal templates={commonTemplates} onClaim={handleClaimFree} />;
  }

  const rarityConfig = activeRoom ? ROOM_RARITY_CONFIG[activeRoom.rarity as RoomRarity] : null;

  // Determine preview URL: rendered combo > room static
  const previewUrl = activeRoom?.renderUrl || activeRoom?.previewUrl;
  const previewPath = previewUrl?.split("?")[0];
  const isVideo = previewPath?.endsWith(".mp4");
  const isAnimated = previewPath?.endsWith(".html");
  const isRendering = activeRoom?.renderStatus === "pending" || activeRoom?.renderStatus === "rendering";
  const isFailed = activeRoom?.renderStatus === "failed";
  // Show "Atualizar cena" when character+room equipped but no render exists yet
  const needsRender = activeRoom?.characterId && !activeRoom?.renderUrl && !isRendering && !isFailed && activeRoom?.renderStatus !== "completed";

  const ownedTemplates = templates.filter((t) => t.owned);
  const templatesByRarity = ROOM_RARITY_ORDER.reduce<Record<string, ShopTemplate[]>>(
    (acc, rarity) => {
      acc[rarity] = templates.filter((t) => t.rarity === rarity && !t.owned);
      return acc;
    },
    {}
  );

  const ownedCharacters = characters.filter((c) => c.owned);
  const charactersByRarity = CHARACTER_RARITY_ORDER.reduce<Record<string, ShopCharacter[]>>(
    (acc, rarity) => {
      acc[rarity] = characters.filter((c) => c.rarity === rarity && !c.owned);
      return acc;
    },
    {}
  );

  return (
    <div className="bg-white dark:bg-[#0B0F1A] h-[calc(100dvh-80px)] lg:h-dvh overflow-hidden">
      {/* Split layout: room left + shop right (desktop) */}
      <div className="flex flex-col h-full lg:flex-row">
        {/* Room panel */}
        {activeRoom ? (
          <div className="relative w-full h-[40dvh] min-h-[180px] flex-shrink-0 lg:h-full lg:w-[58%] overflow-hidden bg-zinc-100 dark:bg-surface-base flex items-center justify-center">
            {/* Glow background */}
            <div className="absolute inset-0 z-0 pointer-events-none">
              <div className="absolute inset-0 bg-gradient-to-br from-primary-500/5 via-transparent to-primary-500/5 dark:from-primary-500/10 dark:via-surface-base dark:to-primary-500/5" />
              <div className="absolute inset-0 dark:shadow-[inset_0_0_80px_rgba(139,92,246,0.2),inset_0_0_160px_rgba(139,92,246,0.08)]" />
              <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary-500/20 dark:via-primary-500/40 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-primary-500/15 dark:via-primary-500/30 to-transparent" />
              <div className="absolute inset-y-0 left-0 w-px bg-gradient-to-b from-transparent via-primary-500/10 dark:via-primary-500/20 to-transparent" />
              <div className="hidden lg:block absolute inset-y-0 right-0 w-px bg-gradient-to-b from-transparent via-primary-500/15 dark:via-primary-500/30 to-transparent" />
            </div>

            {isVideo ? (
              <video
                key={previewUrl}
                src={previewUrl}
                autoPlay
                muted
                loop
                playsInline
                poster={activeRoom.previewUrl || undefined}
                className="h-full w-auto max-w-full object-contain z-[1]"
                onError={(e) => console.error("[Room] Video error:", e)}
              />
            ) : isAnimated ? (
              <iframe
                src={previewUrl}
                title={activeRoom.templateName}
                className="h-full w-auto max-w-full border-0 z-[1]"
                scrolling="no"
                allowFullScreen
              />
            ) : (
              <img
                src={activeRoom.previewUrl}
                alt={activeRoom.templateName}
                className="h-full w-auto max-w-full object-contain z-[1]"
              />
            )}

            {/* Render progress overlay */}
            {isRendering && (() => {
              const stageInfo = renderProgress
                ? getStageProgress(t, renderProgress.stage, renderProgress.currentFrame, renderProgress.totalFrames)
                : { label: t("render.starting"), pct: 2 };

              return (
                <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[2px] z-10">
                  <div className="flex flex-col items-center gap-3 p-5 rounded-xl bg-black/60 backdrop-blur-md border border-white/10 min-w-[260px] max-w-[320px]">
                    <DotSpinner size="sm" className="text-primary-400" />
                    <span className="text-xs font-semibold text-zinc-200">{stageInfo.label}</span>

                    {/* Progress bar — always visible */}
                    <div className="w-full bg-zinc-800 rounded-full h-2 overflow-hidden">
                      <div
                        className="h-full bg-primary-500 rounded-full transition-all duration-1000 ease-out"
                        style={{ width: `${stageInfo.pct}%` }}
                      />
                    </div>

                    <div className="flex justify-between w-full text-[10px] text-zinc-400">
                      <span>{Math.round(stageInfo.pct)}%</span>
                      {renderProgress && renderProgress.estimatedDurationSec > 0 && (
                        <span className="flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {formatTimeRemaining(t, renderProgress)}
                        </span>
                      )}
                    </div>

                    <button
                      onClick={handleRetryRender}
                      className="mt-1 flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-zinc-300 transition-colors"
                    >
                      <RefreshCw className="w-3 h-3" />
                      {t("render.forceNewRender")}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Render failed overlay */}
            {isFailed && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/30 backdrop-blur-[2px] z-10">
                <div className="flex flex-col items-center gap-3 p-5 rounded-xl bg-black/60 backdrop-blur-md border border-red-500/20">
                  <AlertTriangle className="w-6 h-6 text-red-400" />
                  <div className="text-center">
                    <p className="text-sm font-semibold text-zinc-200">{t("render.failedTitle")}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">{t("render.failedSubtitle")}</p>
                  </div>
                  <button
                    onClick={handleRetryRender}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-500 text-white transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {t("render.retry")}
                  </button>
                </div>
              </div>
            )}

            {/* "Atualizar cena" button — shown when character+room equipped but no render */}
            {needsRender && (
              <div className="absolute bottom-20 lg:bottom-6 inset-x-0 flex flex-col items-center gap-2 z-10">
                {renderError && (
                  <div className="px-3 py-1.5 rounded-lg bg-red-500/20 border border-red-500/30 backdrop-blur-md">
                    <span className="text-[10px] text-red-300">{renderError}</span>
                  </div>
                )}
                <button
                  onClick={handleRetryRender}
                  className="flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-full bg-primary-600/90 hover:bg-primary-500 text-white backdrop-blur-md border border-primary-400/30 transition-all shadow-lg shadow-primary-500/20"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {t("render.updateScene")}
                </button>
              </div>
            )}

            {/* Gradients */}
            <div className="absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/20 dark:from-black/40 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-white/80 dark:from-black/60 to-transparent pointer-events-none lg:h-24 lg:from-white/90 lg:dark:from-[#0B0F1A]/80 lg:via-white/40 lg:dark:via-[#0B0F1A]/40" />
            <div className="hidden lg:block absolute inset-y-0 right-0 w-24 bg-gradient-to-l from-white dark:from-[#0B0F1A] via-white/50 dark:via-[#0B0F1A]/50 to-transparent pointer-events-none" />

            {/* Coins badge — mobile only */}
            <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/70 dark:bg-black/40 backdrop-blur-md border border-zinc-200/50 dark:border-white/10 z-10 lg:hidden">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-sm font-semibold text-amber-300">{coins}</span>
            </div>

            {/* Room info overlay — both mobile and desktop */}
            <div className="absolute bottom-2 left-4 z-10 lg:bottom-6 lg:left-6">
              {rarityConfig && (
                <span className={cn(
                  "inline-block px-3 py-1 text-[10px] font-bold uppercase tracking-wider rounded-full border backdrop-blur-md mb-1.5 lg:text-[11px] lg:px-3.5",
                  rarityConfig.colors.badge
                )}>
                  {rarityConfig.label}
                </span>
              )}
              <p className="text-lg font-bold text-zinc-900 dark:text-white drop-shadow-lg lg:text-2xl">{activeRoom.templateName}</p>
              {activeRoom.characterName && (
                <p className="text-xs text-zinc-600 dark:text-zinc-300 drop-shadow-lg mt-0.5 lg:text-sm lg:mt-1">{activeRoom.characterName}</p>
              )}
            </div>

            {/* Accent line */}
            <div className={cn(
              "absolute bottom-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent to-transparent lg:hidden",
              rarityConfig?.colors.accentLine,
            )} />
          </div>
        ) : (
          <div className="relative w-full h-[35dvh] min-h-[180px] flex-shrink-0 lg:h-full lg:w-[58%] overflow-hidden flex items-center justify-center bg-zinc-100 dark:bg-surface-base">
            <div className="flex flex-col items-center gap-3 text-center px-6">
              <div className="w-16 h-16 rounded-2xl bg-primary-500/10 border border-primary-500/20 flex items-center justify-center">
                <Castle className="w-8 h-8 text-primary-400" />
              </div>
              <p className="text-lg font-bold text-zinc-800 dark:text-zinc-100">{t("myRoom")}</p>
              <p className="text-sm text-zinc-500">{t("selectPrompt")}</p>
            </div>
            <div className="absolute top-4 right-4 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/70 dark:bg-black/40 backdrop-blur-md border border-zinc-200/50 dark:border-white/10 z-10 lg:hidden">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-sm font-semibold text-amber-300">{coins}</span>
            </div>
          </div>
        )}

        {/* Shop panel */}
        <div className="flex-1 flex flex-col overflow-hidden lg:h-full lg:border-l lg:border-zinc-200 dark:lg:border-zinc-800/50">
          {/* Shop header: coins + tabs */}
          <div className="flex-shrink-0">
            {/* Tabs + coins row */}
            <div className="flex items-center border-b border-zinc-200 dark:border-zinc-800/50 bg-white/80 dark:bg-[#0B0F1A]/80 backdrop-blur-sm">
              <div className="flex flex-1">
                {([
                  { key: "mine" as const, label: t("shop.tabMine"), icon: <Castle className="w-3.5 h-3.5" />, count: ownedCharacters.length + ownedTemplates.length },
                  { key: "characters" as const, label: t("shop.tabCharacters"), icon: <Users className="w-3.5 h-3.5" />, count: characters.filter((c) => !c.owned).length },
                  { key: "rooms" as const, label: t("shop.tabRooms"), icon: <Sparkles className="w-3.5 h-3.5" />, count: templates.filter((tpl) => !tpl.owned).length },
                ]).map((tab) => (
                  <button
                    key={tab.key}
                    onClick={() => setShopTab(tab.key)}
                    className={cn(
                      "flex-1 flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition-colors relative",
                      shopTab === tab.key
                        ? "text-primary-400"
                        : "text-zinc-500 hover:text-zinc-300"
                    )}
                  >
                    {tab.icon}
                    {tab.label}
                    {tab.count > 0 && (
                      <span className={cn(
                        "text-[9px] font-bold min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center",
                        shopTab === tab.key
                          ? "bg-primary-500/20 text-primary-300"
                          : "bg-zinc-200 text-zinc-500 dark:bg-zinc-800"
                      )}>
                        {tab.count}
                      </span>
                    )}
                    {shopTab === tab.key && (
                      <div className="absolute bottom-0 inset-x-4 h-[2px] bg-primary-500 rounded-full" />
                    )}
                  </button>
                ))}
              </div>
              {/* Coins — desktop only (mobile shows on preview) */}
              <div className="hidden lg:flex items-center gap-1.5 px-4 py-1.5 mr-2 rounded-full bg-amber-500/10 border border-amber-500/20 flex-shrink-0">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-sm font-semibold text-amber-300">{coins}</span>
              </div>
            </div>
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto">
            <div className="px-4 py-5 space-y-6 lg:px-6 lg:py-6">
              {/* ═══ TAB: MEU ESPAÇO ═══ */}
              {shopTab === "mine" && (
                <>
                  {ownedCharacters.length > 0 && (
                    <section>
                      <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Users className="w-3 h-3 text-primary-400" />
                        {t("shop.myCharacters")}
                        <span className="text-[10px] text-zinc-600 font-normal normal-case tracking-normal">{t("shop.count", { count: ownedCharacters.length })}</span>
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
                        {ownedCharacters.map((c) => (
                          <CharacterTemplateCard
                            key={c.id}
                            character={c}
                            owned
                            isActive={c.isActive}
                            userCoins={coins}
                            userLevel={userLevel}
                            onPress={() => setDetailCharacter(c)}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {ownedTemplates.length > 0 && (
                    <section>
                      <h2 className="text-xs font-bold text-zinc-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <Castle className="w-3 h-3 text-primary-400" />
                        {t("shop.myRooms")}
                        <span className="text-[10px] text-zinc-600 font-normal normal-case tracking-normal">{t("shop.count", { count: ownedTemplates.length })}</span>
                      </h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
                        {ownedTemplates.map((t) => (
                          <RoomTemplateCard
                            key={t.id}
                            template={t}
                            owned
                            isActive={t.isActive}
                            userCoins={coins}
                            userLevel={userLevel}
                            onPress={() => setDetailTarget(t)}
                            onSelect={handleSelect}
                          />
                        ))}
                      </div>
                    </section>
                  )}

                  {ownedCharacters.length === 0 && ownedTemplates.length === 0 && (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 flex items-center justify-center mb-4">
                        <Castle className="w-7 h-7 text-zinc-600" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-400">{t("shop.emptyTitle")}</p>
                      <p className="text-xs text-zinc-600 mt-1">{t("shop.emptySubtitle")}</p>
                      <button
                        onClick={() => setShopTab("characters")}
                        className="mt-4 px-4 py-2 text-xs font-semibold rounded-lg bg-primary-600 hover:bg-primary-500 text-white transition-colors"
                      >
                        {t("shop.exploreShop")}
                      </button>
                    </div>
                  )}
                </>
              )}

              {/* ═══ TAB: PERSONAGENS ═══ */}
              {shopTab === "characters" && (
                <>
                  {characters.some((c) => !c.owned) ? (
                    <div className="space-y-6">
                      {CHARACTER_RARITY_ORDER.map((rarity) => {
                        const items = charactersByRarity[rarity];
                        if (!items || items.length === 0) return null;
                        const config = ROOM_RARITY_CONFIG[rarity];
                        return (
                          <section key={`char-${rarity}`}>
                            <div className="flex items-center gap-2 mb-3">
                              <div className={cn("w-1.5 h-1.5 rounded-full", config.colors.dot || config.colors.text.replace("text-", "bg-"))} />
                              <span className={cn("text-xs font-bold uppercase tracking-wider", config.colors.text)}>{config.label}</span>
                              <span className="text-[10px] text-zinc-600">{t("shop.count", { count: items.length })}</span>
                              <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800/60" />
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
                              {items.map((c) => (
                                <CharacterTemplateCard
                                  key={c.id}
                                  character={c}
                                  owned={false}
                                  isActive={false}
                                  userCoins={coins}
                                  userLevel={userLevel}
                                  onPress={() => setDetailCharacter(c)}
                                />
                              ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 flex items-center justify-center mb-4">
                        <Users className="w-7 h-7 text-zinc-600" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-400">{t("shop.allCharactersOwnedTitle")}</p>
                      <p className="text-xs text-zinc-600 mt-1">{t("shop.allCharactersOwnedSubtitle")}</p>
                    </div>
                  )}
                </>
              )}

              {/* ═══ TAB: QUARTOS ═══ */}
              {shopTab === "rooms" && (
                <>
                  {templates.some((t) => !t.owned) ? (
                    <div className="space-y-6">
                      {ROOM_RARITY_ORDER.map((rarity) => {
                        const items = templatesByRarity[rarity];
                        if (!items || items.length === 0) return null;
                        const config = ROOM_RARITY_CONFIG[rarity];
                        return (
                          <section key={rarity}>
                            <div className="flex items-center gap-2 mb-3">
                              <div className={cn("w-1.5 h-1.5 rounded-full", config.colors.dot || config.colors.text.replace("text-", "bg-"))} />
                              <span className={cn("text-xs font-bold uppercase tracking-wider", config.colors.text)}>{config.label}</span>
                              <span className="text-[10px] text-zinc-600">{t("shop.count", { count: items.length })}</span>
                              <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800/60" />
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
                              {items.map((tpl) => (
                                <RoomTemplateCard
                                  key={tpl.id}
                                  template={tpl}
                                  owned={false}
                                  isActive={false}
                                  userCoins={coins}
                                  userLevel={userLevel}
                                  onPress={() => setDetailTarget(tpl)}
                                  onSelect={() => {}}
                                />
                              ))}
                            </div>
                          </section>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center py-16 text-center">
                      <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-700/50 flex items-center justify-center mb-4">
                        <Castle className="w-7 h-7 text-zinc-600" />
                      </div>
                      <p className="text-sm font-semibold text-zinc-400">{t("shop.allRoomsOwnedTitle")}</p>
                      <p className="text-xs text-zinc-600 mt-1">{t("shop.allRoomsOwnedSubtitle")}</p>
                    </div>
                  )}

                  {/* Coming Soon */}
                  <section className="pt-3">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
                      <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">{t("shop.comingSoon")}</span>
                      <div className="flex-1 h-px bg-zinc-200 dark:bg-zinc-800/60" />
                    </div>
                    <div className="space-y-2.5">
                      <ComingSoonCard icon="🐾" title={t("shop.comingSoonPets")} description={t("shop.comingSoonPetsDesc")} />
                      <ComingSoonCard icon="🎨" title={t("shop.comingSoonDecorations")} description={t("shop.comingSoonDecorationsDesc")} />
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Room detail modal */}
      {detailTarget && (
        <TemplateDetailModal
          template={detailTarget}
          owned={detailTarget.owned}
          isActive={detailTarget.isActive}
          userCoins={coins}
          userLevel={userLevel}
          onPurchase={handlePurchase}
          onSelect={() => handleSelect(detailTarget.id)}
          onClose={() => setDetailTarget(null)}
          purchasing={purchasing}
        />
      )}

      {/* Character detail modal */}
      {detailCharacter && (
        <CharacterDetailModal
          character={detailCharacter}
          owned={detailCharacter.owned}
          isActive={detailCharacter.isActive}
          userCoins={coins}
          userLevel={userLevel}
          onPurchase={handlePurchaseCharacter}
          onSelect={() => handleSelectCharacter(detailCharacter.id)}
          onClose={() => setDetailCharacter(null)}
          purchasing={purchasing}
        />
      )}
    </div>
  );
}
