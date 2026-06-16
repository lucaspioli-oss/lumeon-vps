"use client";

/** Aba "Histórico": resumo de tempo, tempo por matéria e sessões recentes. Fase 2. */

import { useCallback, useEffect, useState } from "react";
import { Loader2, Clock, CalendarDays, Flame } from "lucide-react";

interface SessionItem {
  id: string;
  subjectName: string | null;
  subjectColor: string | null;
  topicName: string | null;
  date: string;
  durationSec: number;
  kind: string;
  questionsTotal: number | null;
  questionsCorrect: number | null;
}

interface Stats {
  totalSeconds: number;
  totalSessions: number;
  weekSeconds: number;
  weekSessions: number;
  perSubject: {
    subjectId: string | null;
    name: string;
    color: string | null;
    seconds: number;
    questionsTotal: number;
    questionsCorrect: number;
    accuracyPct: number | null;
  }[];
}

const KIND_LABEL: Record<string, string> = {
  theory: "Teoria", exercises: "Exercícios", review: "Revisão", simulation: "Simulado",
};

function fmtDur(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h > 0) return `${h}h${m ? ` ${m}min` : ""}`;
  return `${m}min`;
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function StudyHistory({ planId }: { planId: string }) {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [sRes, stRes] = await Promise.all([
        fetch(`/api/estudos/sessions?planId=${planId}`),
        fetch(`/api/estudos/stats?planId=${planId}`),
      ]);
      const sData = await sRes.json();
      const stData = await stRes.json();
      setSessions(sData.sessions ?? []);
      setStats(stData);
    } catch {
      /* silencioso */
    } finally {
      setLoading(false);
    }
  }, [planId]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-indigo-400 animate-spin" /></div>;
  }

  const maxSubjectSec = Math.max(1, ...(stats?.perSubject.map((s) => s.seconds) ?? [1]));

  return (
    <div className="space-y-5">
      {/* Resumo */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard icon={<Clock className="w-4 h-4 text-indigo-400" />} label="Total" value={fmtDur(stats?.totalSeconds ?? 0)} />
        <StatCard icon={<CalendarDays className="w-4 h-4 text-indigo-400" />} label="Esta semana" value={fmtDur(stats?.weekSeconds ?? 0)} />
        <StatCard icon={<Flame className="w-4 h-4 text-amber-400" />} label="Sessões" value={String(stats?.totalSessions ?? 0)} />
      </div>

      {/* Tempo por matéria */}
      {stats && stats.perSubject.length > 0 && (
        <div className="rounded-2xl bg-surface-card border border-zinc-800 p-4">
          <h3 className="text-sm font-semibold text-zinc-200 mb-3">Tempo por matéria</h3>
          <div className="space-y-2.5">
            {stats.perSubject.map((s) => (
              <div key={s.subjectId ?? s.name}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-300">{s.name}</span>
                  <span className="text-zinc-500">
                    {s.accuracyPct != null && (
                      <span
                        className={s.accuracyPct >= 70 ? "text-emerald-400/90" : "text-amber-400/90"}
                        title={`${s.questionsCorrect}/${s.questionsTotal} questões`}
                      >
                        {s.accuracyPct}% acerto ·{" "}
                      </span>
                    )}
                    {fmtDur(s.seconds)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div className="h-full rounded-full" style={{ width: `${(s.seconds / maxSubjectSec) * 100}%`, backgroundColor: s.color ?? "#8B5CF6" }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sessões recentes */}
      <div>
        <h3 className="text-sm font-semibold text-zinc-200 mb-3">Sessões recentes</h3>
        {sessions.length === 0 ? (
          <p className="text-sm text-zinc-500 text-center py-8">
            Nenhuma sessão registrada ainda. Use a aba <span className="text-indigo-300">Estudar</span> para começar.
          </p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="rounded-xl bg-surface-card border border-zinc-800 px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: s.subjectColor ?? "#8B5CF6" }} />
                    <p className="text-sm font-medium text-zinc-100 truncate">
                      {s.subjectName ?? "Sessão livre"}{s.topicName ? ` · ${s.topicName}` : ""}
                    </p>
                  </div>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    {fmtDate(s.date)} · {KIND_LABEL[s.kind] ?? s.kind}
                    {s.questionsTotal != null ? ` · ${s.questionsCorrect ?? 0}/${s.questionsTotal} questões` : ""}
                  </p>
                </div>
                <span className="text-sm font-semibold text-indigo-300 flex-shrink-0">{fmtDur(s.durationSec)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-surface-card border border-zinc-800 p-3 text-center">
      <div className="flex justify-center mb-1">{icon}</div>
      <div className="text-base font-bold text-zinc-100">{value}</div>
      <div className="text-[11px] text-zinc-500">{label}</div>
    </div>
  );
}
