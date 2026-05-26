"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Header } from "@/components/layout/header";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { RecurringSection } from "@/components/finance/recurring-section";
import { TransactionForm } from "@/components/finance/transaction-form";

export function RecorrentesClient() {
  const t = useTranslations("finance");
  const [hideValues, setHideValues] = useState(false);
  const [isTxFormOpen, setIsTxFormOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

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
            aria-label={t("recurring.pageTitle")}
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-zinc-100 sm:text-xl">
              {t("recurring.pageTitle")}
            </h1>
            <p className="text-xs text-zinc-500">
              {t("recurring.pageSubtitle")}
            </p>
          </div>
        </div>

        <RecurringSection
          hideValues={hideValues}
          variant="full"
          limit={0}
          refreshKey={refreshKey}
          onCreateRequest={() => setIsTxFormOpen(true)}
        />

        <TransactionForm
          isOpen={isTxFormOpen}
          defaultMode="recurring"
          onClose={() => setIsTxFormOpen(false)}
          onSuccess={() => setRefreshKey((k) => k + 1)}
          onRefresh={() => setRefreshKey((k) => k + 1)}
        />
      </main>
    </>
  );
}
