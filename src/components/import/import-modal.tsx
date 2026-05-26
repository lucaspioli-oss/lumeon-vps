"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Upload, FileSpreadsheet, CheckCircle, AlertTriangle, Loader2, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ClassifiedGroup {
  module: string;
  confidence: number;
  rowCount: number;
  sheetName: string;
  columnMapping: Record<string, string>;
  samplePreview: string[];
  dateRange?: string;
}

interface AnalysisResult {
  classification: {
    groups: ClassifiedGroup[];
    unclassifiedCount: number;
    totalRows: number;
  };
  sheets: { name: string; headers: string[]; totalRows: number; rows: string[][] }[];
  format: string;
}

interface ImportResult {
  results: { module: string; imported: number; skipped: number; errors: number }[];
  totalImported: number;
  totalSkipped: number;
}

const MODULE_INFO: Record<string, { emoji: string; color: string }> = {
  financas: { emoji: "💰", color: "text-green-400" },
  habitos: { emoji: "🎯", color: "text-primary-400" },
  tarefas: { emoji: "☑️", color: "text-blue-400" },
  refeicoes: { emoji: "🍽️", color: "text-orange-400" },
  agua: { emoji: "💧", color: "text-cyan-400" },
  eventos: { emoji: "📅", color: "text-violet-400" },
};

export function ImportModal({ isOpen, onClose }: ImportModalProps) {
  const t = useTranslations("import");
  const tCommon = useTranslations("common");
  const [step, setStep] = useState<"upload" | "analyzing" | "preview" | "importing" | "done" | "error">("upload");
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [selectedModules, setSelectedModules] = useState<Set<string>>(new Set());
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const reset = useCallback(() => {
    setStep("upload");
    setAnalysis(null);
    setImportResult(null);
    setSelectedModules(new Set());
    setExpandedGroup(null);
    setErrorMessage("");
    setFileName("");
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  const analyzeFile = useCallback(async (file: File) => {
    setFileName(file.name);
    setStep("analyzing");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/import/analyze", { method: "POST", body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("error.analyzeFailed"));
      setAnalysis(data);
      setSelectedModules(new Set(data.classification.groups.map((g: ClassifiedGroup) => g.module)));
      setStep("preview");
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : t("error.analyzeFileFailed"));
      setStep("error");
    }
  }, [t]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) analyzeFile(file);
  }, [analyzeFile]);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) analyzeFile(file);
  }, [analyzeFile]);

  const handleImport = useCallback(async () => {
    if (!analysis) return;
    setStep("importing");
    try {
      const res = await fetch("/api/import/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groups: analysis.classification.groups,
          sheets: analysis.sheets,
          selectedModules: [...selectedModules],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("error.importFailed"));
      setImportResult(data);
      setStep("done");
    } catch (e) {
      setErrorMessage(e instanceof Error ? e.message : t("error.importDataFailed"));
      setStep("error");
    }
  }, [analysis, selectedModules, t]);

  const toggleModule = (mod: string) => {
    setSelectedModules(prev => {
      const next = new Set(prev);
      if (next.has(mod)) next.delete(mod);
      else next.add(mod);
      return next;
    });
  };

  const moduleLabel = (mod: string) => (MODULE_INFO[mod] ? t(`modules.${mod}`) : mod);

  if (!isOpen || !mounted) return null;

  const modal = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={handleClose} />
      <div className="relative w-full max-w-lg bg-surface-card border border-zinc-700/60 rounded-2xl shadow-2xl animate-in slide-in-from-bottom-4 duration-300 max-h-[85vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary-500/10 border border-primary-500/30 flex items-center justify-center">
              <Upload className="w-4 h-4 text-primary-400" />
            </div>
            <h2 className="font-semibold text-zinc-100">{t("title")}</h2>
          </div>
          <button onClick={handleClose} className="text-zinc-500 hover:text-zinc-300 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Upload */}
          {step === "upload" && (
            <div className="space-y-4">
              <p className="text-sm text-zinc-400">
                {t("upload.description")}
              </p>

              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileRef.current?.click()}
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all",
                  dragOver ? "border-primary-500 bg-primary-500/5" : "border-zinc-700 hover:border-zinc-500"
                )}
              >
                <FileSpreadsheet className="w-10 h-10 text-zinc-500 mx-auto mb-3" />
                <p className="text-sm text-zinc-300 font-medium">{t("upload.dropHere")}</p>
                <p className="text-xs text-zinc-500 mt-1">{t("upload.clickToSelect")}</p>
                <p className="text-[10px] text-zinc-600 mt-3">{t("upload.fileHint")}</p>
                <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.json,.txt,.tsv" className="hidden" onChange={handleFileSelect} />
              </div>
            </div>
          )}

          {/* Analyzing */}
          {step === "analyzing" && (
            <div className="flex flex-col items-center gap-4 py-12">
              <Loader2 className="w-10 h-10 text-primary-400 animate-spin" />
              <p className="text-sm text-zinc-300">{t("analyzing.title", { fileName })}</p>
              <p className="text-xs text-zinc-500">{t("analyzing.subtitle")}</p>
            </div>
          )}

          {/* Preview */}
          {step === "preview" && analysis && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-zinc-300">
                  {t.rich("preview.identified", {
                    count: analysis.classification.totalRows,
                    strong: (chunks) => <span className="font-bold text-zinc-100">{chunks}</span>,
                  })}
                </p>
                <span className="text-[10px] text-zinc-500">{fileName}</span>
              </div>

              <div className="space-y-2">
                {analysis.classification.groups.map((group) => {
                  const info = MODULE_INFO[group.module] || { emoji: "📄", color: "text-zinc-400" };
                  const isSelected = selectedModules.has(group.module);
                  const isExpanded = expandedGroup === group.module;
                  return (
                    <div key={group.module + group.sheetName} className={cn(
                      "rounded-xl border transition-all",
                      isSelected ? "border-zinc-700 bg-zinc-800/40" : "border-zinc-800 bg-zinc-900/30 opacity-60"
                    )}>
                      <div className="flex items-center gap-3 px-4 py-3">
                        <button
                          onClick={() => toggleModule(group.module)}
                          className={cn(
                            "w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors",
                            isSelected ? "border-primary-500 bg-primary-500 text-white" : "border-zinc-600"
                          )}
                        >
                          {isSelected && <CheckCircle className="w-3 h-3" />}
                        </button>
                        <span className="text-lg">{info.emoji}</span>
                        <div className="flex-1 min-w-0">
                          <p className={cn("text-sm font-semibold", info.color)}>{moduleLabel(group.module)}</p>
                          <p className="text-[11px] text-zinc-500">
                            {t("preview.records", { count: group.rowCount })}
                            {group.dateRange ? ` · ${group.dateRange}` : ""}
                            {group.confidence >= 0.9 ? "" : ` · ${t("preview.confidence", { percent: Math.round(group.confidence * 100) })}`}
                          </p>
                        </div>
                        {group.samplePreview?.length > 0 && (
                          <button onClick={() => setExpandedGroup(isExpanded ? null : group.module)} className="text-zinc-500 hover:text-zinc-300 transition-colors">
                            <ChevronDown className={cn("w-4 h-4 transition-transform", isExpanded && "rotate-180")} />
                          </button>
                        )}
                      </div>
                      {isExpanded && group.samplePreview?.length > 0 && (
                        <div className="px-4 pb-3 border-t border-zinc-800 pt-2">
                          <p className="text-[10px] text-zinc-500 mb-1.5 uppercase tracking-wider">{t("preview.sample")}</p>
                          {group.samplePreview.slice(0, 5).map((s, i) => (
                            <p key={i} className="text-xs text-zinc-400 truncate">{s}</p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {analysis.classification.unclassifiedCount > 0 && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-yellow-500/5 border border-yellow-500/20">
                  <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0" />
                  <p className="text-xs text-yellow-400">{t("preview.unclassified", { count: analysis.classification.unclassifiedCount })}</p>
                </div>
              )}
            </div>
          )}

          {/* Importing */}
          {step === "importing" && (
            <div className="flex flex-col items-center gap-4 py-12">
              <Loader2 className="w-10 h-10 text-primary-400 animate-spin" />
              <p className="text-sm text-zinc-300">{t("importing.title")}</p>
              <p className="text-xs text-zinc-500">{t("importing.subtitle")}</p>

            </div>
          )}

          {/* Done */}
          {step === "done" && importResult && (
            <div className="space-y-4">
              <div className="flex flex-col items-center gap-3 py-4">
                <CheckCircle className="w-12 h-12 text-green-400" />
                <p className="text-lg font-bold text-zinc-100">{t("done.imported", { count: importResult.totalImported })}</p>
                {importResult.totalSkipped > 0 && (
                  <p className="text-xs text-zinc-500">{t("done.skipped", { count: importResult.totalSkipped })}</p>
                )}
              </div>
              <div className="space-y-1.5">
                {importResult.results.map((r) => {
                  const info = MODULE_INFO[r.module] || { emoji: "📄", color: "text-zinc-400" };
                  return (
                    <div key={r.module} className="flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-800/40">
                      <span className="text-sm">
                        <span className="mr-1.5">{info.emoji}</span>
                        <span className={info.color}>{moduleLabel(r.module)}</span>
                      </span>
                      <span className="text-xs text-zinc-400">
                        <span className="text-green-400 font-medium">{r.imported}</span> {t("done.importedCount")}
                        {r.skipped > 0 && <span className="ml-2 text-zinc-500">{t("done.skippedCount", { count: r.skipped })}</span>}
                        {r.errors > 0 && <span className="ml-2 text-red-400">{t("done.errorsCount", { count: r.errors })}</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Error */}
          {step === "error" && (
            <div className="flex flex-col items-center gap-3 py-8">
              <AlertTriangle className="w-12 h-12 text-red-400" />
              <p className="text-sm text-red-300 font-medium">{t("error.title")}</p>
              <p className="text-xs text-zinc-400 text-center max-w-xs">{errorMessage}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-zinc-800 shrink-0">
          {step === "preview" && (
            <Button
              onClick={handleImport}
              disabled={selectedModules.size === 0}
              className="w-full gap-2"
            >
              <Upload className="w-4 h-4" />
              {selectedModules.size > 0
                ? t("footer.importButtonWithCount", {
                    count: analysis?.classification.groups.filter(g => selectedModules.has(g.module)).reduce((s, g) => s + g.rowCount, 0) || 0,
                  })
                : t("footer.importButton")}
            </Button>
          )}
          {(step === "done" || step === "error") && (
            <div className="flex gap-2">
              {step === "error" && (
                <Button onClick={reset} variant="secondary" className="flex-1">{tCommon("retry")}</Button>
              )}
              <Button onClick={handleClose} className="flex-1">{step === "done" ? tCommon("finish") : tCommon("close")}</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
