"use client";

/**
 * Revisões espaçadas devidas hoje (inclui atrasadas, com destaque).
 * "Amanhã" adia (snooze) — não existe mais pular destrutivo.
 */

import { useCallback, useEffect, useState } from "react";
import { Check, Clock3, Loader2, CalendarCheck2, StickyNote } from "lucide-react";
import { cn } from "@/lib/utils";

interface ReviewItem {
  id: string;
  topicName: string;
  topicNotes: string | null;
  subjectName: string | null;
  subjectColor: string | null;
  intervalDays: number;
  stage: number;
  overdue: boolean;
}

export function StudyReviews({ onChange }: { onChange?: () => void }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openNotes, setOpenNotes] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/estudos/reviews");
      const data = await res.json();
      setReviews(data.reviews ?? []);
    } catch {
      /* silencioso */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (id: string, outcome: "done" | "later") => {
    setBusyId(id);
    setReviews((prev) => prev.filter((r) => r.id !== id));
    try {
      await fetch(`/api/estudos/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outcome }),
      });
      onChange?.();
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="w-6 h-6 text-indigo-400 animate-spin" />
      </div>
    );
  }

  if (reviews.length === 0) {
    return (
      <div className="text-center py-10">
        <CalendarCheck2 className="w-10 h-10 text-emerald-400/70 mx-auto mb-3" />
        <p className="text-zinc-300 font-medium">Nenhuma revisão para hoje 🎉</p>
        <p className="text-sm text-zinc-500 mt-1">
          Estude um tópico e o app agenda as revisões automaticamente (1, 7, 30 e 90 dias).
        </p>
      </div>
    );
  }

  const overdueCount = reviews.filter((r) => r.overdue).length;

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">
        {reviews.length} {reviews.length === 1 ? "revisão" : "revisões"} para hoje
        {overdueCount > 0 && (
          <span className="text-amber-400"> · {overdueCount} {overdueCount === 1 ? "atrasada" : "atrasadas"}</span>
        )}
      </p>
      {reviews.map((r) => (
        <div
          key={r.id}
          className={cn(
            "rounded-xl bg-surface-card border p-4",
            r.overdue ? "border-amber-500/30" : "border-zinc-800",
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                  style={{ backgroundColor: r.subjectColor ?? "#8B5CF6" }}
                />
                <p className="font-medium text-zinc-100 truncate">{r.topicName}</p>
                {r.overdue && (
                  <span className="flex-shrink-0 text-[10px] font-bold uppercase tracking-wide text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full px-1.5 py-0.5">
                    atrasada
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 mt-0.5">
                {r.subjectName ?? "—"} · revisão de {r.intervalDays}d
              </p>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={() => resolve(r.id, "later")}
                disabled={busyId === r.id}
                title="Adiar para amanhã"
                className="flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-500 hover:text-zinc-300 border border-zinc-800 transition-colors"
              >
                <Clock3 className="w-3.5 h-3.5" /> Amanhã
              </button>
              <button
                onClick={() => resolve(r.id, "done")}
                disabled={busyId === r.id}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 px-3 py-2 text-sm font-medium transition-colors"
              >
                <Check className="w-4 h-4" /> Revisei
              </button>
            </div>
          </div>

          {r.topicNotes && (
            <div className="mt-2">
              <button
                onClick={() => setOpenNotes(openNotes === r.id ? null : r.id)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-300/80 hover:text-indigo-200 transition-colors"
              >
                <StickyNote className="w-3 h-3" />
                {openNotes === r.id ? "Esconder anotações" : "Ver anotações do tópico"}
              </button>
              {openNotes === r.id && (
                <p className="mt-1.5 text-xs text-zinc-400 whitespace-pre-wrap rounded-lg bg-zinc-900/50 border border-zinc-800 px-3 py-2">
                  {r.topicNotes}
                </p>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
