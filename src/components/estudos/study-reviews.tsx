"use client";

/** Aba "Revisões": revisões espaçadas devidas hoje. Fase 3. */

import { useCallback, useEffect, useState } from "react";
import { Check, SkipForward, Loader2, CalendarCheck2 } from "lucide-react";

interface ReviewItem {
  id: string;
  topicName: string;
  subjectName: string | null;
  subjectColor: string | null;
  intervalDays: number;
  stage: number;
}

export function StudyReviews({ onChange }: { onChange?: () => void }) {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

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

  useEffect(() => { load(); }, [load]);

  const resolve = async (id: string, outcome: "done" | "skipped") => {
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
    return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-indigo-400 animate-spin" /></div>;
  }

  if (reviews.length === 0) {
    return (
      <div className="text-center py-14">
        <CalendarCheck2 className="w-10 h-10 text-emerald-400/70 mx-auto mb-3" />
        <p className="text-zinc-300 font-medium">Nenhuma revisão para hoje 🎉</p>
        <p className="text-sm text-zinc-500 mt-1">
          Estude um tópico e o app agenda as revisões automaticamente (1, 7, 30 e 90 dias).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-zinc-400">
        {reviews.length} {reviews.length === 1 ? "revisão pendente" : "revisões pendentes"} para hoje
      </p>
      {reviews.map((r) => (
        <div key={r.id} className="rounded-xl bg-surface-card border border-zinc-800 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: r.subjectColor ?? "#8B5CF6" }} />
              <p className="font-medium text-zinc-100 truncate">{r.topicName}</p>
            </div>
            <p className="text-xs text-zinc-500 mt-0.5">
              {r.subjectName ?? "—"} · revisão de {r.intervalDays}d
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              onClick={() => resolve(r.id, "skipped")}
              disabled={busyId === r.id}
              className="rounded-lg px-2.5 py-2 text-zinc-500 hover:text-zinc-300 border border-zinc-800 transition-colors"
              aria-label="Pular"
            >
              <SkipForward className="w-4 h-4" />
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
      ))}
    </div>
  );
}
