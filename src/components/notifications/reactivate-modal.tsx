"use client";

import { useState, useEffect } from "react";
import { useTranslations } from "next-intl";
import { Bell, BellOff } from "lucide-react";

export function ReactivateNotificationsModal() {
  const t = useTranslations("notifications");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((data) => {
        if (data.notifPausedReason === "inactivity") {
          setShow(true);
        }
      })
      .catch(() => {});
  }, []);

  if (!show) return null;

  const reactivate = async () => {
    setLoading(true);
    try {
      await fetch("/api/notifications/reactivate", { method: "POST" });
      setShow(false);
    } catch {
      setLoading(false);
    }
  };

  const keepPaused = async () => {
    setLoading(true);
    try {
      // Persiste a escolha para o aviso não reaparecer a cada F5.
      await fetch("/api/notifications/keep-paused", { method: "POST" });
    } catch {
      // Mesmo que falhe, fechamos o aviso nesta sessão.
    }
    setShow(false);
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface-card border border-zinc-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-500/15 border border-primary-500/30 flex items-center justify-center">
            <BellOff className="w-7 h-7 text-primary-400" />
          </div>
        </div>

        <h2 className="text-lg font-bold text-white text-center mb-2">
          {t("reactivate.title")}
        </h2>
        <p className="text-sm text-zinc-400 text-center mb-6 leading-relaxed">
          {t("reactivate.description")}
        </p>

        <div className="flex flex-col gap-2">
          <button
            onClick={reactivate}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary-600 hover:bg-primary-500 text-white font-semibold rounded-xl transition-colors disabled:opacity-50"
          >
            <Bell className="w-4 h-4" />
            {loading ? t("reactivate.reactivating") : t("reactivate.reactivate")}
          </button>
          <button
            onClick={keepPaused}
            disabled={loading}
            className="w-full px-4 py-2.5 text-sm text-zinc-500 hover:text-zinc-300 transition-colors disabled:opacity-50"
          >
            {t("reactivate.keepPaused")}
          </button>
        </div>

        <p className="text-xs text-zinc-600 text-center mt-4 leading-relaxed">
          {t.rich("reactivate.footer", {
            strong: (chunks) => <span className="text-zinc-400 font-medium">{chunks}</span>,
          })}
        </p>
      </div>
    </div>
  );
}
