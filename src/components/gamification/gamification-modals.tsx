"use client";

import { useEffect, useState, useCallback } from "react";
import { BadgeUnlockModal } from "@/components/ui/badge-unlock-modal";
import { LevelUpModal } from "@/components/ui/level-up-modal";
import { invalidateCaches } from "@/hooks/use-cached-fetch";
import { BADGES } from "@/lib/constants";
import type { BadgeDefinition } from "@/types";

/**
 * Global gamification modals — renders BadgeUnlockModal + LevelUpModal
 * Listens for "badge-unlocked", "badge-notification-click", and "level-up" window events.
 * Mounted once in ClientProviders so modals work on ALL pages.
 */
export function GamificationModals() {
  const [badgeQueue, setBadgeQueue] = useState<BadgeDefinition[]>([]);
  const [isBadgeOpen, setIsBadgeOpen] = useState(false);
  const [isLevelUpOpen, setIsLevelUpOpen] = useState(false);
  const [levelUpLevel, setLevelUpLevel] = useState(0);
  const [levelUpTitle, setLevelUpTitle] = useState("");

  const handleNewBadges = useCallback((newBadges: BadgeDefinition[]) => {
    if (!newBadges || newBadges.length === 0) return;
    setBadgeQueue(prev => {
      // Deduplicate — prevent same badge from being added twice
      const existingIds = new Set(prev.map(b => b.id));
      const unique = newBadges.filter(b => !existingIds.has(b.id));
      if (unique.length === 0) return prev;
      return [...prev, ...unique];
    });
    setIsBadgeOpen(true);
  }, []);

  const handleCloseBadge = useCallback(() => {
    setBadgeQueue(prev => prev.slice(1));
  }, []);

  // Close modal when queue empties (separate from state updater to avoid side-effect)
  useEffect(() => {
    if (badgeQueue.length === 0 && isBadgeOpen) {
      setIsBadgeOpen(false);
    }
  }, [badgeQueue.length, isBadgeOpen]);

  const handleCloseLevelUp = useCallback(() => {
    setIsLevelUpOpen(false);
    // Se há badges na fila, abre o modal de badge
    if (badgeQueue.length > 0) {
      setIsBadgeOpen(true);
    }
  }, [badgeQueue.length]);

  // Listen for badge-unlocked events
  useEffect(() => {
    const handler = (e: CustomEvent) => {
      if (e.detail?.newBadges?.length > 0) {
        handleNewBadges(e.detail.newBadges);
        // Badges may grant XP — refresh stats across all pages
        invalidateCaches("/api/stats");
      }
    };
    window.addEventListener("badge-unlocked", handler as EventListener);
    return () => window.removeEventListener("badge-unlocked", handler as EventListener);
  }, [handleNewBadges]);

  // Listen for badge notification clicks (bell icon)
  useEffect(() => {
    const handler = (e: CustomEvent) => {
      const badge = BADGES.find(b => b.id === e.detail?.badgeId);
      if (badge) handleNewBadges([badge]);
    };
    window.addEventListener("badge-notification-click", handler as EventListener);
    return () => window.removeEventListener("badge-notification-click", handler as EventListener);
  }, [handleNewBadges]);

  // Listen for level-up events
  useEffect(() => {
    const handler = (e: CustomEvent) => {
      const { level, title } = e.detail ?? {};
      if (level && title) {
        setLevelUpLevel(level);
        setLevelUpTitle(title);
        setIsLevelUpOpen(true);
        // Invalidate cached stats so all pages show the new level
        invalidateCaches("/api/stats", "/api/profile");
      }
    };
    window.addEventListener("level-up", handler as EventListener);
    return () => window.removeEventListener("level-up", handler as EventListener);
  }, []);

  return (
    <>
      <LevelUpModal
        isOpen={isLevelUpOpen}
        level={levelUpLevel}
        title={levelUpTitle}
        onClose={handleCloseLevelUp}
      />
      <BadgeUnlockModal
        isOpen={isBadgeOpen && !isLevelUpOpen}
        badge={badgeQueue[0] ?? null}
        onClose={handleCloseBadge}
      />
    </>
  );
}
