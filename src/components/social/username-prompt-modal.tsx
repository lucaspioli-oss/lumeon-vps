"use client";

import { useState, useEffect, useRef } from "react";
import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface UsernamePromptModalProps {
  isOpen: boolean;
  onComplete: (username: string) => void;
}

export function UsernamePromptModal({ isOpen, onComplete }: UsernamePromptModalProps) {
  const t = useTranslations("social");
  const [username, setUsername] = useState("");
  const [status, setStatus] = useState<"idle" | "checking" | "available" | "taken" | "invalid">("idle");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const formatValid = /^[a-z0-9_]{3,20}$/.test(username);

  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);

    if (!username || username.length < 3) {
      setStatus("idle");
      return;
    }

    if (!formatValid) {
      setStatus("invalid");
      return;
    }

    setStatus("checking");
    timerRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/username/check?username=${encodeURIComponent(username)}`);
        const data = await res.json();
        setStatus(data.available ? "available" : "taken");
      } catch {
        setStatus("idle");
      }
    }, 500);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [username, formatValid]);

  const handleSave = async () => {
    if (status !== "available") return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });

      if (res.ok) {
        onComplete(username);
      } else {
        const data = await res.json();
        setError(data.error || t("usernameModal.saveError"));
      }
    } catch {
      setError(t("usernameModal.connectionError"));
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-sm p-6 animate-in slide-in-from-bottom duration-300">
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-full bg-primary-500/10 flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl">👤</span>
          </div>
          <h2 className="text-lg font-bold text-zinc-800 dark:text-zinc-100 mb-1">
            {t("usernameModal.title")}
          </h2>
          <p className="text-sm text-zinc-500">
            {t("usernameModal.subtitle")}
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-zinc-400">@</span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                placeholder={t("usernameModal.placeholder")}
                maxLength={20}
                className="w-full pl-8 pr-10 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
                autoFocus
              />
              {username.length >= 3 && (
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {status === "checking" && <DotSpinner size="sm" className="text-zinc-400" />}
                  {status === "available" && <Check size={16} className="text-green-400" />}
                  {status === "taken" && <X size={16} className="text-red-400" />}
                  {status === "invalid" && <X size={16} className="text-red-400" />}
                </div>
              )}
            </div>
            <p className="text-xs text-zinc-500 mt-1.5">
              {t("usernameModal.rules")}
            </p>
            {status === "taken" && (
              <p className="text-xs text-red-400 mt-1">{t("usernameModal.taken")}</p>
            )}
          </div>

          {error && (
            <p className="text-sm text-red-500 text-center">{error}</p>
          )}

          <button
            onClick={handleSave}
            disabled={status !== "available" || saving}
            className={`w-full py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2 ${
              status === "available" && !saving
                ? "bg-primary-500 text-white hover:bg-primary-600"
                : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed"
            }`}
          >
            {saving ? (
              <>
                <DotSpinner size="sm" />
                {t("usernameModal.saving")}
              </>
            ) : (
              t("usernameModal.submit")
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
