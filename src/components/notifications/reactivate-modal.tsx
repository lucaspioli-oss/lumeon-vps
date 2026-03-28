"use client";

import { useState, useEffect } from "react";
import { Bell, BellOff } from "lucide-react";

export function ReactivateNotificationsModal() {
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

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-surface-card border border-zinc-700/60 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in fade-in zoom-in-95 duration-200">
        <div className="flex justify-center mb-4">
          <div className="w-14 h-14 rounded-2xl bg-primary-500/15 border border-primary-500/30 flex items-center justify-center">
            <BellOff className="w-7 h-7 text-primary-400" />
          </div>
        </div>

        <h2 className="text-lg font-bold text-white text-center mb-2">
          Bem-vindo de volta! 🎉
        </h2>
        <p className="text-sm text-zinc-400 text-center mb-6 leading-relaxed">
          Suas notificações do WhatsApp estavam pausadas por inatividade. Quer reativar?
        </p>

        <div className="flex flex-col gap-2">
          <button
            onClick={reactivate}
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary-600 hover:bg-primary-500 text-white font-semibold rounded-xl transition-colors disabled:opacity-50"
          >
            <Bell className="w-4 h-4" />
            {loading ? "Reativando..." : "Reativar notificações"}
          </button>
          <button
            onClick={() => setShow(false)}
            className="w-full px-4 py-2.5 text-sm text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            Manter pausado
          </button>
        </div>
      </div>
    </div>
  );
}
