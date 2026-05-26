"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, AlertCircle, Info, CheckCircle2, Bell } from "lucide-react";

interface FinanceAlert {
  id: string;
  type: string;
  severity: "info" | "warning" | "critical";
  title: string;
  message: string;
  acknowledged: boolean;
  createdAt: string;
}

const severityConfig = {
  info: {
    Icon: Info,
    bg: "bg-violet-500/10",
    border: "border-violet-500/30",
    text: "text-violet-300",
    glow: "shadow-[0_0_15px_rgba(139,92,246,0.15)]",
  },
  warning: {
    Icon: AlertTriangle,
    bg: "bg-amber-500/10",
    border: "border-amber-500/30",
    text: "text-amber-300",
    glow: "shadow-[0_0_15px_rgba(245,158,11,0.18)]",
  },
  critical: {
    Icon: AlertCircle,
    bg: "bg-rose-500/10",
    border: "border-rose-500/30",
    text: "text-rose-300",
    glow: "shadow-[0_0_18px_rgba(244,63,94,0.22)]",
  },
} as const;

export function AlertsFeed({ limit = 5, refreshKey }: { limit?: number; refreshKey?: number }) {
  const t = useTranslations("finance");
  const [alerts, setAlerts] = useState<FinanceAlert[]>([]);
  const [loading, setLoading] = useState(true);

  const formatRelativeTime = (iso: string) => {
    const ms = Date.now() - new Date(iso).getTime();
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return t("alerts.now");
    if (minutes < 60) return t("alerts.minutesAgo", { count: minutes });
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return t("alerts.hoursAgo", { count: hours });
    const days = Math.floor(hours / 24);
    if (days < 30) return t("alerts.daysAgo", { count: days });
    const months = Math.floor(days / 30);
    return t("alerts.monthsAgo", { count: months });
  };

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(
        `/api/finance/alerts?acknowledged=false&limit=${limit}`,
      );
      if (!res.ok) throw new Error("Falha ao carregar alertas");
      const data = await res.json();
      setAlerts(data.alerts ?? []);
    } catch (err) {
      console.error("[AlertsFeed]", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit, refreshKey]);

  const handleAck = async (id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
    fetch(`/api/finance/alerts/${id}/ack`, { method: "POST" }).catch(() => {
      // se falhar, recarrega
      load();
    });
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4">
        <div className="space-y-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-16 animate-pulse rounded-xl bg-zinc-900/50"
            />
          ))}
        </div>
      </div>
    );
  }

  if (alerts.length === 0) return null;

  return (
    <div className="rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-4 backdrop-blur-sm">
      <div className="mb-3 flex items-center gap-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-300">
          <Bell size={16} />
        </div>
        <div>
          <h3 className="text-sm font-semibold text-zinc-100">
            {t("alerts.title", { count: alerts.length })}
          </h3>
          <p className="text-[11px] text-zinc-500">{t("alerts.subtitle")}</p>
        </div>
      </div>

      <div className="space-y-2">
        {alerts.map((alert) => {
          const cfg = severityConfig[alert.severity];
          return (
            <div
              key={alert.id}
              className={`relative overflow-hidden rounded-xl border ${cfg.border} ${cfg.bg} p-3 ${cfg.glow}`}
            >
              <div className="flex items-start gap-3">
                <div className={`mt-0.5 ${cfg.text}`}>
                  <cfg.Icon size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-semibold text-zinc-100">
                    {alert.title}
                  </h4>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-zinc-400">
                    {alert.message}
                  </p>
                  <span className="mt-1 block text-[10px] text-zinc-600">
                    {formatRelativeTime(alert.createdAt)}
                  </span>
                </div>
                <button
                  onClick={() => handleAck(alert.id)}
                  className="shrink-0 rounded-lg p-1 text-zinc-500 transition hover:bg-zinc-800/40 hover:text-zinc-200"
                  aria-label={t("alerts.markAsRead")}
                >
                  <CheckCircle2 size={14} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
