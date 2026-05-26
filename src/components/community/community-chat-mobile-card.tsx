"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { MessagesSquare, ChevronRight } from "lucide-react";

/**
 * Card de acesso ao chat exibido na home da comunidade no mobile (no desktop o
 * chat aparece inline na lateral). Leva à tela de chat em tela cheia.
 */
export function CommunityChatMobileCard({
  slug,
  themeColor,
  glowColor,
  className,
}: {
  slug: string;
  themeColor: string;
  glowColor: string;
  className?: string;
}) {
  const t = useTranslations("community");
  return (
    <Link
      href={`/comunidade/${slug}/chat`}
      className={className}
      style={{ textDecoration: "none" }}
    >
      <div
        className="flex items-center gap-3 p-4 rounded-2xl border bg-surface-card transition-colors active:scale-[0.99]"
        style={{
          borderColor: `${themeColor}40`,
          boxShadow: `0 0 0 1px ${themeColor}20, 0 0 20px ${themeColor}10`,
        }}
      >
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: `linear-gradient(135deg, ${themeColor}, ${glowColor})` }}
        >
          <MessagesSquare className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
            </span>
            <span className="text-sm font-bold text-zinc-100">{t("chatMobileCard.live")}</span>
          </div>
          <p className="text-xs text-zinc-500 mt-0.5">
            {t("chatMobileCard.subtitle")}
          </p>
        </div>
        <ChevronRight className="w-5 h-5 text-zinc-500 shrink-0" />
      </div>
    </Link>
  );
}
