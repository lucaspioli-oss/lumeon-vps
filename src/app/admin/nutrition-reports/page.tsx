"use client";

import { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import {
  ClipboardCheck,
  RefreshCw,
  Check,
  X,
  User,
  Clock,
  Barcode,
  ImageOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";

type BarcodeProduct = {
  id: string;
  barcode: string;
  name: string;
  brand: string | null;
  servingSize: string | null;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  source: string;
  verified: boolean;
  updatedAt: string;
};

type Report = {
  id: string;
  barcode: string;
  name: string;
  brand: string | null;
  servingSize: string | null;
  per100g: boolean;
  caloriesKcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number | null;
  sugarG: number | null;
  sodiumMg: number | null;
  calciumMg: number | null;
  ironMg: number | null;
  photoUrl: string;
  status: "pending" | "approved" | "rejected";
  reviewedAt: string | null;
  adminNote: string | null;
  createdAt: string;
  user: { id: string; name: string | null; email: string };
  current: BarcodeProduct | null;
};

const STATUSES = ["pending", "approved", "rejected", "all"] as const;
type StatusFilter = (typeof STATUSES)[number];

const STATUS_LABEL: Record<StatusFilter, string> = {
  pending: "Pendentes",
  approved: "Aprovados",
  rejected: "Rejeitados",
  all: "Todos",
};

const STATUS_BADGE: Record<Report["status"], string> = {
  pending: "bg-amber-500/15 border-amber-500/30 text-amber-400",
  approved: "bg-emerald-500/15 border-emerald-500/30 text-emerald-400",
  rejected: "bg-red-500/15 border-red-500/30 text-red-400",
};

function fmt(n: number | null): string {
  if (n === null || n === undefined) return "—";
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default function NutritionReportsPage() {
  const [reports, setReports] = useState<Report[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>("pending");
  const [acting, setActing] = useState<string | null>(null);
  const [zoom, setZoom] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/nutrition-reports?status=${filter}&limit=100`);
      if (!res.ok) {
        setReports([]);
        return;
      }
      const data = await res.json();
      setReports(data.reports ?? []);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  const resolve = async (id: string, action: "approve" | "reject") => {
    if (action === "approve" && !confirm("Aprovar e gravar na base global (verified)?")) return;
    const note =
      action === "reject"
        ? prompt("Motivo da rejeição (opcional):") ?? undefined
        : undefined;
    setActing(id);
    try {
      const res = await fetch(`/api/admin/nutrition-reports/${id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        alert(`Falha ao ${action === "approve" ? "aprovar" : "rejeitar"}: ${data.error ?? res.status}`);
        return;
      }
      await load();
    } finally {
      setActing(null);
    }
  };

  const pendingCount = reports.filter((r) => r.status === "pending").length;

  return (
    <div className="min-h-screen bg-surface-base p-4 sm:p-6">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary-500/10 border border-primary-500/30 flex items-center justify-center">
              <ClipboardCheck className="w-5 h-5 text-primary-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-zinc-100">Tabelas Nutricionais</h1>
              <p className="text-sm text-zinc-400">
                Moderação de correções de código de barras
                {filter === "pending" && pendingCount > 0 && ` · ${pendingCount} na fila`}
              </p>
            </div>
          </div>
          <button
            onClick={load}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-zinc-200 text-sm transition-colors"
          >
            <RefreshCw className={cn("w-3.5 h-3.5", loading && "animate-spin")} />
            Atualizar
          </button>
        </div>

        {/* Status tabs */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={cn(
                "px-4 py-1.5 rounded-lg text-sm font-medium transition-colors",
                filter === s
                  ? "bg-primary-500/20 text-primary-300 border border-primary-500/40"
                  : "text-zinc-400 hover:text-zinc-200 border border-zinc-700"
              )}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="text-center py-16 text-zinc-500">Carregando...</div>
        ) : reports.length === 0 ? (
          <Card className="p-12 text-center">
            <ClipboardCheck className="w-12 h-12 text-zinc-700 mx-auto mb-3" />
            <p className="text-zinc-400 font-medium">Nada por aqui</p>
            <p className="text-sm text-zinc-600 mt-1">Nenhum report com este status.</p>
          </Card>
        ) : (
          <div className="space-y-4">
            {reports.map((r) => (
              <Card key={r.id} className="overflow-hidden border-zinc-800">
                <div className="p-4 sm:p-5">
                  {/* Top row */}
                  <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span
                          className={cn(
                            "px-2 py-0.5 rounded-full border text-xs font-bold uppercase",
                            STATUS_BADGE[r.status]
                          )}
                        >
                          {r.status}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-zinc-500 font-mono">
                          <Barcode className="w-3.5 h-3.5" /> {r.barcode}
                        </span>
                      </div>
                      <p className="text-base font-semibold text-zinc-100 break-words">
                        {r.name}
                        {r.brand && <span className="text-zinc-400 font-normal"> · {r.brand}</span>}
                      </p>
                      <div className="flex items-center gap-3 mt-1 flex-wrap text-xs text-zinc-500">
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3" /> {r.user.name ?? r.user.email}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDistanceToNow(new Date(r.createdAt), { locale: ptBR, addSuffix: true })}
                        </span>
                        <span>{r.per100g ? "por 100g" : `por porção${r.servingSize ? ` (${r.servingSize})` : ""}`}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    {r.status === "pending" && (
                      <div className="flex items-center gap-2">
                        <button
                          disabled={acting === r.id}
                          onClick={() => resolve(r.id, "approve")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10 text-sm font-medium transition-colors disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" /> Aprovar
                        </button>
                        <button
                          disabled={acting === r.id}
                          onClick={() => resolve(r.id, "reject")}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 text-sm font-medium transition-colors disabled:opacity-50"
                        >
                          <X className="w-4 h-4" /> Rejeitar
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Body: photo + comparison */}
                  <div className="grid grid-cols-1 sm:grid-cols-[160px_1fr] gap-4">
                    {/* Photo */}
                    <div>
                      {r.photoUrl ? (
                        <button
                          onClick={() => setZoom(r.photoUrl)}
                          className="block w-full aspect-[3/4] rounded-lg overflow-hidden border border-zinc-700 bg-zinc-900 hover:border-primary-500/50 transition-colors"
                          title="Ampliar foto"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={r.photoUrl}
                            alt="Tabela nutricional"
                            loading="lazy"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <div className="w-full aspect-[3/4] rounded-lg border border-zinc-800 bg-zinc-900 flex items-center justify-center">
                          <ImageOff className="w-6 h-6 text-zinc-700" />
                        </div>
                      )}
                    </div>

                    {/* Comparison table */}
                    <div className="rounded-lg border border-zinc-800 overflow-hidden">
                      <div className="grid grid-cols-3 text-xs">
                        <div className="px-3 py-2 bg-zinc-900/60 text-zinc-500 font-medium">Campo</div>
                        <div className="px-3 py-2 bg-zinc-900/60 text-primary-300 font-medium">Proposto</div>
                        <div className="px-3 py-2 bg-zinc-900/60 text-zinc-400 font-medium">
                          Atual (global)
                        </div>
                        {(
                          [
                            ["Calorias (kcal)", r.caloriesKcal, r.current?.caloriesKcal],
                            ["Proteína (g)", r.proteinG, r.current?.proteinG],
                            ["Carboidrato (g)", r.carbsG, r.current?.carbsG],
                            ["Gordura (g)", r.fatG, r.current?.fatG],
                          ] as [string, number, number | undefined][]
                        ).map(([label, proposed, current], i) => {
                          const differs = current !== undefined && current !== null && current !== proposed;
                          return (
                            <div key={label} className="contents">
                              <div
                                className={cn(
                                  "px-3 py-1.5 text-zinc-400 border-t border-zinc-800/70",
                                  i % 2 === 0 && "bg-zinc-900/20"
                                )}
                              >
                                {label}
                              </div>
                              <div
                                className={cn(
                                  "px-3 py-1.5 font-medium border-t border-zinc-800/70",
                                  differs ? "text-amber-300" : "text-zinc-200",
                                  i % 2 === 0 && "bg-zinc-900/20"
                                )}
                              >
                                {fmt(proposed)}
                              </div>
                              <div
                                className={cn(
                                  "px-3 py-1.5 text-zinc-400 border-t border-zinc-800/70",
                                  i % 2 === 0 && "bg-zinc-900/20"
                                )}
                              >
                                {r.current ? fmt(current ?? null) : <span className="text-zinc-600">sem base</span>}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Micros (somente no report) */}
                      {(r.fiberG !== null ||
                        r.sugarG !== null ||
                        r.sodiumMg !== null ||
                        r.calciumMg !== null ||
                        r.ironMg !== null) && (
                        <div className="px-3 py-2 border-t border-zinc-800 flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-500">
                          {r.fiberG !== null && <span>Fibra {fmt(r.fiberG)}g</span>}
                          {r.sugarG !== null && <span>Açúcar {fmt(r.sugarG)}g</span>}
                          {r.sodiumMg !== null && <span>Sódio {fmt(r.sodiumMg)}mg</span>}
                          {r.calciumMg !== null && <span>Cálcio {fmt(r.calciumMg)}mg</span>}
                          {r.ironMg !== null && <span>Ferro {fmt(r.ironMg)}mg</span>}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Review footer */}
                  {r.status !== "pending" && (r.reviewedAt || r.adminNote) && (
                    <div className="mt-3 pt-3 border-t border-zinc-800 text-xs text-zinc-500">
                      {r.reviewedAt && (
                        <span>
                          Revisado {formatDistanceToNow(new Date(r.reviewedAt), { locale: ptBR, addSuffix: true })}
                        </span>
                      )}
                      {r.adminNote && <span className="block mt-0.5 text-zinc-400">Nota: {r.adminNote}</span>}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Photo lightbox */}
      {zoom && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoom(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoom}
            alt="Tabela nutricional"
            className="max-w-full max-h-full rounded-lg object-contain"
          />
          <button
            onClick={() => setZoom(null)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-zinc-900/80 border border-zinc-700 flex items-center justify-center text-zinc-300 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
