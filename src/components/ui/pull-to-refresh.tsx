"use client";

import { useRef, useState, useCallback } from "react";

interface PullToRefreshProps {
  onRefresh: () => Promise<void> | void;
  children: React.ReactNode;
}

const THRESHOLD = 60;

export function PullToRefresh({ onRefresh, children }: PullToRefreshProps) {
  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const startY = useRef(0);
  const pulling = useRef(false);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    if (refreshing) return;
    // Only activate when scrolled to top
    const scrollTop = document.documentElement.scrollTop || document.body.scrollTop;
    if (scrollTop > 5) return;
    startY.current = e.touches[0].clientY;
    pulling.current = true;
  }, [refreshing]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!pulling.current || refreshing) return;
    const diff = e.touches[0].clientY - startY.current;
    if (diff < 0) {
      pulling.current = false;
      setPullDistance(0);
      return;
    }
    // Resistance: diminishing returns past threshold
    const capped = Math.min(diff * 0.4, THRESHOLD * 2);
    setPullDistance(capped);
  }, [refreshing]);

  const handleTouchEnd = useCallback(async () => {
    if (!pulling.current) return;
    pulling.current = false;

    if (pullDistance >= THRESHOLD) {
      setRefreshing(true);
      setPullDistance(THRESHOLD);
      try {
        await onRefresh();
      } finally {
        setRefreshing(false);
        setPullDistance(0);
      }
    } else {
      setPullDistance(0);
    }
  }, [pullDistance, onRefresh]);

  const progress = Math.min(pullDistance / THRESHOLD, 1);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="lg:hidden"
    >
      {/* Pull indicator */}
      {(pullDistance > 0 || refreshing) && (
        <div
          className="flex justify-center overflow-hidden"
          style={{ height: pullDistance }}
        >
          <div
            className="flex items-center gap-1.5 mt-2"
            style={{
              opacity: refreshing ? 1 : progress,
              transform: `rotate(${progress * 360}deg)`,
              transition: refreshing ? "none" : "transform 0.1s linear",
            }}
          >
            {refreshing ? (
              <div className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-primary-500 loading-dot" style={{ animationDelay: "0s" }} />
                <span className="w-2 h-2 rounded-full bg-primary-500 loading-dot" style={{ animationDelay: "0.15s" }} />
                <span className="w-2 h-2 rounded-full bg-primary-500 loading-dot" style={{ animationDelay: "0.3s" }} />
              </div>
            ) : (
              <div className="flex gap-1">
                <span className="w-2 h-2 rounded-full bg-primary-400" style={{ opacity: progress }} />
                <span className="w-2 h-2 rounded-full bg-primary-400" style={{ opacity: progress * 0.7 }} />
                <span className="w-2 h-2 rounded-full bg-primary-400" style={{ opacity: progress * 0.4 }} />
              </div>
            )}
          </div>
        </div>
      )}
      {children}
    </div>
  );
}
