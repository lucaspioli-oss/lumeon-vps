"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Download, Loader2, FileSpreadsheet } from "lucide-react";

interface ExportButtonProps {
  monthYear?: string;
  className?: string;
}

export function ExportButton({ monthYear, className }: ExportButtonProps) {
  const t = useTranslations("finance");
  const [downloading, setDownloading] = useState(false);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = monthYear
        ? `/api/finance/export/xlsx?month=${monthYear}`
        : `/api/finance/export/xlsx`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Falha ao gerar arquivo");
      const blob = await res.blob();
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `lumeon-finance-${monthYear ?? t("export.fileFallback")}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(downloadUrl);
    } catch (err) {
      console.error("[ExportButton]", err);
      alert(t("export.errorGenerate"));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleDownload}
      disabled={downloading}
      className={
        className ??
        "flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900/40 px-3 py-1.5 text-xs text-zinc-300 transition hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-60"
      }
      title={t("export.exportExcel")}
    >
      {downloading ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <FileSpreadsheet size={14} />
      )}
      {t("export.export")}
    </button>
  );
}
