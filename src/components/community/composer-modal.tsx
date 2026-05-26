"use client";

import { useEffect, useState, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { X, Send, Loader2, ChevronDown, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";

interface MyCommunity {
  id: string;
  slug: string;
  name: string;
  iconEmoji: string | null;
  themeColor: string;
  glowColor: string;
  myRank: number;
  myRankName?: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Preseleciona comunidade (quando aberto de dentro de uma) */
  defaultSlug?: string;
}

export function ComposerModal({ open, onClose, defaultSlug }: Props) {
  const t = useTranslations("community");
  const PLACEHOLDERS = t.raw("composer.placeholders") as string[];
  const router = useRouter();
  const [communities, setCommunities] = useState<MyCommunity[]>([]);
  const [selected, setSelected] = useState<MyCommunity | null>(null);
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Lock body scroll when open
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [open]);

  // Fetch communities
  useEffect(() => {
    if (!open || loaded) return;
    fetch("/api/communities/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data?.communities) return;
        setCommunities(data.communities);
        const pick = defaultSlug
          ? data.communities.find((c: MyCommunity) => c.slug === defaultSlug)
          : data.communities[0];
        setSelected(pick ?? data.communities[0] ?? null);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [open, defaultSlug, loaded]);

  // Rotate placeholder
  useEffect(() => {
    if (!open) return;
    const tick = setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % PLACEHOLDERS.length);
    }, 4000);
    return () => clearInterval(tick);
  }, [open]);

  // Focus on open
  useEffect(() => {
    if (open) {
      setTimeout(() => textareaRef.current?.focus(), 200);
    } else {
      setContent("");
      setShowPicker(false);
    }
  }, [open]);

  // Esc to close
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) submit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, content, selected]);

  async function submit() {
    if (!selected || !content.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/communities/${selected.slug}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: content.trim() }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        alert(err.error ?? t("composer.postError"));
        return;
      }
      onClose();
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end lg:items-center justify-center p-0 lg:p-6 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full lg:max-w-xl bg-surface-card border-t lg:border border-slate-700 rounded-t-3xl lg:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] lg:max-h-[80vh] animate-in slide-in-from-bottom duration-300"
        onClick={(e) => e.stopPropagation()}
        style={
          selected
            ? {
                boxShadow: `0 0 60px ${selected.themeColor}30, 0 25px 80px rgba(0,0,0,0.6)`,
              }
            : undefined
        }
      >
        {/* Top accent line */}
        {selected && (
          <div
            className="h-1 w-full"
            style={{
              background: `linear-gradient(90deg, ${selected.themeColor}, ${selected.glowColor})`,
              boxShadow: `0 0 12px ${selected.themeColor}`,
            }}
          />
        )}

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800/60">
          <h2 className="text-base font-bold text-zinc-100">{t("composer.title")}</h2>
          <button
            onClick={onClose}
            aria-label={t("composer.close")}
            className="p-1.5 -m-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-slate-800/60 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Community picker */}
        <div className="px-5 py-3 border-b border-slate-800/60 relative">
          {communities.length === 0 && loaded ? (
            <div className="text-sm text-zinc-400 text-center py-2">
              {t("composer.needCommunity")}{" "}
              <a href="/comunidade/explorar" className="text-primary-400 underline">
                {t("composer.explore")}
              </a>
            </div>
          ) : selected ? (
            <>
              <button
                onClick={() => setShowPicker((s) => !s)}
                disabled={communities.length === 1}
                className={cn(
                  "w-full inline-flex items-center gap-3 px-3 py-2 rounded-xl border transition-colors",
                  communities.length > 1
                    ? "hover:bg-slate-800/40 border-slate-700/60"
                    : "border-transparent cursor-default",
                )}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center text-lg shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${selected.themeColor}, ${selected.glowColor})`,
                    boxShadow: `0 0 12px ${selected.themeColor}50`,
                  }}
                >
                  {selected.iconEmoji ?? "🌐"}
                </div>
                <div className="flex-1 text-left min-w-0">
                  <div
                    className="text-sm font-bold truncate"
                    style={{ color: selected.themeColor }}
                  >
                    {selected.name}
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {t("composer.postingIn")}{" "}
                    {selected.myRankName && (
                      <span style={{ color: selected.themeColor }}>{selected.myRankName}</span>
                    )}
                  </div>
                </div>
                {communities.length > 1 && (
                  <ChevronDown
                    className={cn(
                      "w-4 h-4 text-zinc-500 transition-transform",
                      showPicker && "rotate-180",
                    )}
                  />
                )}
              </button>

              {showPicker && (
                <div className="absolute left-5 right-5 top-full mt-1 z-10 bg-surface-elevated border border-slate-700 rounded-xl shadow-xl max-h-60 overflow-y-auto">
                  {communities.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setSelected(c);
                        setShowPicker(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3 py-2.5 hover:bg-slate-800/60 transition-colors text-left",
                        selected.id === c.id && "bg-slate-800/40",
                      )}
                    >
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-base shrink-0"
                        style={{ background: `${c.themeColor}25`, color: c.themeColor }}
                      >
                        {c.iconEmoji ?? "🌐"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-zinc-100 truncate">
                          {c.name}
                        </div>
                      </div>
                      {c.myRank >= 5 && <Sparkles className="w-3 h-3 text-yellow-400" />}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="h-12 bg-slate-800/30 rounded animate-pulse" />
          )}
        </div>

        {/* Textarea */}
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <textarea
            ref={textareaRef}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={PLACEHOLDERS[placeholderIdx]}
            maxLength={4000}
            rows={6}
            className="w-full bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none text-base leading-relaxed min-h-[140px]"
          />
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800/60 bg-slate-900/40">
          <div className="text-xs text-zinc-500 tabular-nums">
            {content.length}/4000
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-4 py-2 text-sm font-semibold text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              {t("composer.cancel")}
            </button>
            <button
              onClick={submit}
              disabled={submitting || !content.trim() || !selected}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-bold text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              style={
                selected
                  ? {
                      background: `linear-gradient(135deg, ${selected.themeColor}, ${selected.glowColor})`,
                      boxShadow: `0 0 16px ${selected.themeColor}40`,
                    }
                  : { background: "rgb(63 63 70)" }
              }
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {t("composer.post")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
