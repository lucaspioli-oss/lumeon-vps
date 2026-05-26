"use client";

import { useTranslations } from "next-intl";
import { Repeat, ExternalLink } from "lucide-react";
import type { EventOccurrence } from "@/types";

interface EventBlockProps {
  event: EventOccurrence;
  style: { top: string; height: string };
  onClick: (event: EventOccurrence) => void;
  compact?: boolean;
}

export function EventBlock({ event, style, onClick, compact }: EventBlockProps) {
  const t = useTranslations("agenda");
  const timeRange = `${event.startTime}–${event.endTime}`;
  const isGoogle = event.isGoogleEvent;
  const hasGoogleLink = !!event.htmlLink;

  const handleClick = () => {
    if (isGoogle && !event.googleEventId) {
      // Pure Google event without local copy — open in Google
      if (event.htmlLink) window.open(event.htmlLink, "_blank");
    } else {
      // Local event (synced or not) — open edit form
      onClick(event);
    }
  };

  return (
    <button
      onClick={handleClick}
      className={cn(
        "absolute left-1 right-1 rounded-lg px-2 py-1 text-left overflow-hidden z-10",
        "transition-all duration-200",
        "hover:scale-[1.02] hover:z-20",
        "backdrop-blur-sm",
        "cursor-pointer"
      )}
      style={{
        top: style.top,
        height: style.height,
        minHeight: "22px",
        borderLeft: `4px solid ${event.color}`,
        background: `linear-gradient(135deg, ${event.color}28 0%, ${event.color}12 100%)`,
        boxShadow: `inset 0 1px 0 ${event.color}15`,
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = `0 0 12px ${event.color}30, inset 0 1px 0 ${event.color}20`;
        e.currentTarget.style.background = `linear-gradient(135deg, ${event.color}35 0%, ${event.color}18 100%)`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = `inset 0 1px 0 ${event.color}15`;
        e.currentTarget.style.background = `linear-gradient(135deg, ${event.color}28 0%, ${event.color}12 100%)`;
      }}
    >
      <p className={cn(
        "font-semibold text-zinc-800 dark:text-zinc-100 truncate leading-tight",
        compact ? "text-[10px]" : "text-xs"
      )}>
        {isGoogle && (
          <GoogleIcon className="w-2.5 h-2.5 inline-block mr-1 -mt-0.5 opacity-70" />
        )}
        {event.title}
      </p>
      {!compact && (
        <p className="text-[10px] text-zinc-400 flex items-center gap-1 mt-0.5">
          {event.isAllDay ? t("block.allDay") : timeRange}
          {event.isRecurring && <Repeat className="w-2.5 h-2.5 inline-block opacity-70" />}
          {hasGoogleLink && <ExternalLink className="w-2.5 h-2.5 inline-block opacity-70" />}
        </p>
      )}
    </button>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
    </svg>
  );
}

function cn(...classes: (string | false | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}
