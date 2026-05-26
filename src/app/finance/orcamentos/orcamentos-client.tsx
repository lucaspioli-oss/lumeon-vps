"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { BudgetsSection } from "@/components/finance/budgets-section";
import { format } from "date-fns";
import type { Locale as DateFnsLocale } from "date-fns";
import { useDateLocale } from "@/lib/hooks/use-date-locale";

const monthLabel = (ym: string, dfLocale: DateFnsLocale) => {
  const [y, m] = ym.split("-").map(Number);
  return format(new Date(y, m - 1, 1), "MMMM yyyy", { locale: dfLocale });
};

const shiftMonth = (ym: string, delta: number) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export function OrcamentosClient() {
  const t = useTranslations("finance");
  const dfLocale = useDateLocale();
  const [monthYear, setMonthYear] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [hideValues, setHideValues] = useState(false);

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
            aria-label={t("budgets.pageTitle")}
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">
              {t("budgets.pageTitle")}
            </h1>
            <p className="text-xs text-zinc-500">
              {t("budgets.pageSubtitle")}
            </p>
          </div>
        </div>

        {/* Month selector */}
        <div className="mb-4 flex items-center justify-center gap-2 rounded-2xl border border-zinc-800/60 bg-zinc-950/40 p-2">
          <button
            onClick={() => setMonthYear(shiftMonth(monthYear, -1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={t("budgets.prevMonth")}
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-[140px] text-center text-sm font-medium capitalize text-zinc-200">
            {monthLabel(monthYear, dfLocale)}
          </span>
          <button
            onClick={() => setMonthYear(shiftMonth(monthYear, 1))}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-800/60 hover:text-zinc-200"
            aria-label={t("budgets.nextMonth")}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <BudgetsSection
          monthYear={monthYear}
          hideValues={hideValues}
          variant="full"
          limit={0}
        />
      </main>
    </>
  );
}
