"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { X, Users, MessageCircle, Sparkles, ArrowRight } from "lucide-react";

const WHATSAPP_URL = process.env.NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL;

/**
 * Banner de aviso do lançamento da feature de Comunidade.
 * Aparece no /dash até o usuário clicar em "X" (dismiss persistido).
 */
export function CommunityAnnouncementBanner() {
  const t = useTranslations("community");
  const [show, setShow] = useState(false);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/user/community-announcement")
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        setShow(!!data.show);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleDismiss() {
    setDismissing(true);
    setShow(false); // hide immediately, optimistic
    try {
      await fetch("/api/user/dismiss-community-announcement", {
        method: "POST",
      });
    } catch {
      // se falhar, na próxima visita aparece de novo (não é crítico)
    } finally {
      setDismissing(false);
    }
  }

  if (!show) return null;

  return (
    <div className="max-w-md lg:max-w-7xl mx-auto px-5 lg:px-4 pt-6">
      <div
        className="relative overflow-hidden rounded-2xl border border-primary-500/40 p-4 lg:p-5"
        style={{
          background:
            "linear-gradient(135deg, rgba(139,92,246,0.18) 0%, rgba(255,46,159,0.12) 50%, rgba(0,229,255,0.10) 100%)",
        }}
      >
        {/* Glow decorativo */}
        <div className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full bg-primary-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 -left-20 w-64 h-64 rounded-full bg-neon-pink/20 blur-3xl" />

        {/* Close */}
        <button
          type="button"
          onClick={handleDismiss}
          disabled={dismissing}
          aria-label={t("announcement.dismiss")}
          title={t("announcement.dismiss")}
          className="absolute top-3 right-3 p-1.5 rounded-lg text-zinc-300 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-50 z-10"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-amber-300 community-sparkle" />
            <span className="text-[10px] uppercase tracking-widest font-bold text-amber-300">
              {t("announcement.newFeature")}
            </span>
          </div>

          <h3 className="text-lg lg:text-2xl font-bold text-zinc-100 mb-1.5">
            {t("announcement.title")}
          </h3>
          <p className="text-sm text-zinc-300 mb-4 lg:max-w-2xl leading-relaxed">
            {t("announcement.body")}
          </p>

          <div className="flex flex-col sm:flex-row gap-2">
            <Link
              href="/comunidade"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary-500 hover:bg-primary-400 text-white font-semibold text-sm shadow-lg shadow-primary-500/40 transition-transform hover:scale-[1.02]"
            >
              <Users className="w-4 h-4" />
              {t("announcement.ctaCommunities")}
              <ArrowRight className="w-4 h-4" />
            </Link>

            {WHATSAPP_URL && (
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-semibold text-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                {t("announcement.ctaWhatsapp")}
              </a>
            )}
          </div>

          <p className="text-[10px] text-zinc-500 mt-3">
            {t("announcement.dismissHint")}
          </p>
        </div>
      </div>
    </div>
  );
}
