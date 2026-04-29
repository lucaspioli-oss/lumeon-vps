"use client";

import { useEffect, useState } from "react";
import { Header } from "@/components/layout/header";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { GoalsSection } from "@/components/finance/goals-section";

export function MetasClient() {
  const [hideValues, setHideValues] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"active" | "all">("active");

  useEffect(() => {
    if (typeof window === "undefined") return;
    setHideValues(localStorage.getItem("lumeon:finance:hide-values") === "1");
  }, []);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-4 pb-24 pt-4 sm:pb-6">
        <div className="mb-4 flex items-center gap-3">
          <Link
            href="/finance"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900/40 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-200"
            aria-label="Voltar"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">
              Metas financeiras
            </h1>
            <p className="text-xs text-zinc-500">
              Defina objetivos, acompanhe a evolução e desbloqueie conquistas.
            </p>
          </div>
        </div>

        <div className="mb-4 flex gap-2">
          <button
            onClick={() => setStatusFilter("active")}
            className={`rounded-lg px-3 py-1.5 text-xs transition ${
              statusFilter === "active"
                ? "bg-violet-500 text-white"
                : "border border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
            }`}
          >
            Ativas
          </button>
          <button
            onClick={() => setStatusFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-xs transition ${
              statusFilter === "all"
                ? "bg-violet-500 text-white"
                : "border border-zinc-800 bg-zinc-900/40 text-zinc-400 hover:border-zinc-700"
            }`}
          >
            Todas
          </button>
        </div>

        <GoalsSection
          hideValues={hideValues}
          variant="full"
          limit={0}
          status={statusFilter}
        />
      </main>
    </>
  );
}
