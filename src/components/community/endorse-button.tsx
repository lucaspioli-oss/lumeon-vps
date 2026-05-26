"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ThumbsUp, X, Loader2, Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  slug: string;
  targetUserId: string;
  targetName: string;
  alreadyEndorsed: boolean;
  isSelf: boolean;
  themeColor: string;
  size?: "sm" | "md";
}

export function EndorseButton({
  slug,
  targetUserId,
  targetName,
  alreadyEndorsed: initialEndorsed,
  isSelf,
  themeColor,
  size = "sm",
}: Props) {
  const t = useTranslations("community");
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [endorsed, setEndorsed] = useState(initialEndorsed);

  if (isSelf) return null;

  if (endorsed) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full font-medium border",
          size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs",
        )}
        style={{
          color: themeColor,
          borderColor: `${themeColor}66`,
          backgroundColor: `${themeColor}1a`,
        }}
        title={t("endorse.alreadyEndorsed")}
      >
        <Check className={size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5"} />
        {t("endorse.endorsed")}
      </span>
    );
  }

  async function handleSubmit() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/communities/${slug}/endorse/${targetUserId}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: message.trim() || undefined }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        alert(data.error ?? t("endorse.error"));
        return;
      }
      setEndorsed(true);
      setOpen(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center gap-1 rounded-full font-medium border transition-colors",
          size === "sm" ? "px-2 py-0.5 text-[10px]" : "px-3 py-1 text-xs",
          "text-zinc-400 border-slate-700 hover:border-current",
        )}
        style={{ ["--hover-color" as string]: themeColor }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = themeColor;
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = "";
        }}
      >
        <ThumbsUp className={size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5"} />
        {t("endorse.endorse")}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
          onClick={() => !submitting && setOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface-card border border-slate-700/60 p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-bold text-zinc-100 mb-1">
                  {t("endorse.modalTitle", { name: targetName })}
                </h3>
                <p className="text-sm text-zinc-400">
                  {t("endorse.modalBody")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={submitting}
                aria-label={t("endorse.close")}
                className="text-zinc-500 hover:text-zinc-300 disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("endorse.messagePlaceholder")}
              rows={3}
              maxLength={280}
              className="w-full px-3 py-2 rounded-lg bg-surface-elevated border border-slate-700/60 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-primary-500/40 resize-none"
            />
            <div className="text-xs text-zinc-500 mb-4 mt-1 text-right">
              {message.length}/280
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={submitting}
                className="flex-1 px-4 py-2.5 rounded-xl bg-surface-elevated border border-slate-700/60 text-sm font-semibold text-zinc-300 hover:border-slate-600 disabled:opacity-50"
              >
                {t("endorse.cancel")}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-semibold text-white shadow-lg disabled:opacity-50"
                style={{
                  background: `linear-gradient(135deg, ${themeColor}, ${themeColor}cc)`,
                  boxShadow: `0 0 16px ${themeColor}40`,
                }}
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ThumbsUp className="w-4 h-4" />
                )}
                {t("endorse.endorse")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
