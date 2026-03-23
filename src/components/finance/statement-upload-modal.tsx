"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import {
  X,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { emitBadgeUnlock } from "@/lib/badge-events";
import { DotSpinner } from "@/components/ui/dot-spinner";

interface ClassifiedTransaction {
  date: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  suggestedEmoji: string | null;
  macroGroup: string;
  isDuplicate: boolean;
}

interface UserCategory {
  id: string;
  name: string;
  emoji: string;
}

interface StatementUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

type Step = "upload" | "review" | "success";

const ACCEPTED_EXTENSIONS = ".csv,.ofx,.qfx,.pdf";
const ACCEPTED_MIMES = [
  "text/csv",
  "application/csv",
  "application/x-ofx",
  "application/pdf",
  "application/vnd.ms-excel",
];

export function StatementUploadModal({ isOpen, onClose, onSuccess }: StatementUploadModalProps) {
  const [step, setStep] = useState<Step>("upload");
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [bankName, setBankName] = useState<string | null>(null);
  const [format, setFormat] = useState<string | null>(null);
  const [transactions, setTransactions] = useState<(ClassifiedTransaction & { selected: boolean })[]>([]);
  const [categories, setCategories] = useState<UserCategory[]>([]);
  const [importedCount, setImportedCount] = useState(0);
  const [earnedXp, setEarnedXp] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load user categories when modal opens
  useEffect(() => {
    if (isOpen) {
      fetch("/api/categories")
        .then((r) => r.json())
        .then((data) => setCategories(data.categories || data || []))
        .catch(() => {});
    }
  }, [isOpen]);

  const handleClose = () => {
    onClose();
    setTimeout(() => {
      setStep("upload");
      setFile(null);
      setError(null);
      setWarnings([]);
      setTransactions([]);
      setBankName(null);
      setFormat(null);
      setImportedCount(0);
      setEarnedXp(0);
    }, 300);
  };

  const handleFile = useCallback((f: File) => {
    const ext = f.name.toLowerCase().split(".").pop() || "";
    if (!["csv", "ofx", "qfx", "pdf"].includes(ext)) {
      setError("Formato não suportado. Use CSV, OFX ou PDF.");
      return;
    }
    if (f.size > 5 * 1024 * 1024) {
      setError("Arquivo muito grande (máximo 5MB).");
      return;
    }
    setFile(f);
    setError(null);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    },
    [handleFile]
  );

  const handleParse = async () => {
    if (!file) return;
    setParsing(true);
    setError(null);

    try {
      const base64 = await fileToBase64(file);

      const res = await fetch("/api/transactions/import/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          file: base64,
          fileName: file.name,
          mimeType: file.type || "application/octet-stream",
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erro ao processar arquivo");
        return;
      }

      if (data.warnings?.length) {
        setWarnings(data.warnings);
      }

      setBankName(data.bankName);
      setFormat(data.format);

      if (!data.transactions || data.transactions.length === 0) {
        setError("Nenhuma transação encontrada no arquivo.");
        return;
      }

      setTransactions(
        data.transactions.map((t: ClassifiedTransaction) => ({
          ...t,
          selected: !t.isDuplicate,
        }))
      );
      setStep("review");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    const selected = transactions.filter((t) => t.selected);
    if (selected.length === 0) return;

    // Find a fallback category for transactions without suggestedCategoryId
    const fallbackCategory = categories.find((c) => c.name.toLowerCase().includes("outro")) || categories[0];

    setImporting(true);
    setError(null);

    try {
      const res = await fetch("/api/transactions/import/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactions: selected.map((t) => ({
            date: t.date,
            description: t.description,
            amount: t.amount,
            type: t.type,
            categoryId: t.suggestedCategoryId || fallbackCategory?.id,
          })),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erro ao importar");
        return;
      }

      setImportedCount(data.imported);
      setEarnedXp(data.xp);
      if (data.newBadges?.length > 0) emitBadgeUnlock(data.newBadges);
      setStep("success");
    } catch {
      setError("Erro de conexão. Tente novamente.");
    } finally {
      setImporting(false);
    }
  };

  const toggleTransaction = (idx: number) => {
    setTransactions((prev) =>
      prev.map((t, i) => (i === idx ? { ...t, selected: !t.selected } : t))
    );
  };

  const toggleAll = () => {
    const allSelected = transactions.every((t) => t.selected);
    setTransactions((prev) => prev.map((t) => ({ ...t, selected: !allSelected })));
  };

  const updateCategory = (idx: number, categoryId: string) => {
    const cat = categories.find((c) => c.id === categoryId);
    if (!cat) return;
    setTransactions((prev) =>
      prev.map((t, i) =>
        i === idx
          ? {
              ...t,
              suggestedCategoryId: cat.id,
              suggestedCategoryName: cat.name,
              suggestedEmoji: cat.emoji,
            }
          : t
      )
    );
  };

  const selectedCount = transactions.filter((t) => t.selected).length;
  const selectedTotal = transactions
    .filter((t) => t.selected)
    .reduce((sum, t) => sum + (t.type === "expense" ? -t.amount : t.amount), 0);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="bg-white dark:bg-surface-card border border-zinc-200 dark:border-zinc-800 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col animate-in slide-in-from-bottom duration-300">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-primary-400" />
            <h2 className="font-semibold text-zinc-800 dark:text-zinc-100">
              {step === "upload" && "Importar Extrato"}
              {step === "review" && "Revisar Transações"}
              {step === "success" && "Importação Concluída"}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5 text-zinc-400" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* ── Step 1: Upload ── */}
          {step === "upload" && (
            <div className="space-y-4">
              <div
                className={cn(
                  "border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer",
                  dragOver
                    ? "border-primary-400 bg-primary-500/5"
                    : file
                      ? "border-green-400 bg-green-500/5"
                      : "border-zinc-300 dark:border-zinc-700 hover:border-primary-400"
                )}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={ACCEPTED_EXTENSIONS}
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleFile(f);
                  }}
                />

                {file ? (
                  <div className="space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto" />
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                      {file.name}
                    </p>
                    <p className="text-xs text-zinc-500">
                      {(file.size / 1024).toFixed(0)} KB — clique para trocar
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Upload className="w-10 h-10 text-zinc-400 mx-auto" />
                    <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                      Arraste o arquivo aqui
                    </p>
                    <p className="text-xs text-zinc-500">
                      ou clique para selecionar — CSV, OFX, QFX ou PDF
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 text-red-500 text-sm">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                onClick={handleParse}
                disabled={!file || parsing}
                className={cn(
                  "w-full py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2",
                  file && !parsing
                    ? "bg-primary-500 text-white hover:bg-primary-600"
                    : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed"
                )}
              >
                {parsing ? (
                  <>
                    <DotSpinner size="sm" />
                    Processando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Processar Arquivo
                  </>
                )}
              </button>

              <p className="text-xs text-zinc-400 text-center">
                Formatos suportados: CSV (Nubank, Itaú, Bradesco, Inter, C6, BTG), OFX/QFX e PDF
              </p>
            </div>
          )}

          {/* ── Step 2: Review ── */}
          {step === "review" && (
            <div className="space-y-3">
              {/* Info banner */}
              {(bankName || format) && (
                <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1">
                  {bankName && <span className="font-medium">{bankName}</span>}
                  {format && (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 uppercase">
                      {format}
                    </span>
                  )}
                  <span>{transactions.length} transações encontradas</span>
                </div>
              )}

              {/* Warnings */}
              {warnings.length > 0 && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs space-y-1">
                  {warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Select all */}
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer text-sm text-zinc-600 dark:text-zinc-400">
                  <input
                    type="checkbox"
                    checked={transactions.length > 0 && transactions.every((t) => t.selected)}
                    onChange={toggleAll}
                    className="rounded border-zinc-300 dark:border-zinc-600 text-primary-500 focus:ring-primary-500"
                  />
                  Selecionar todas
                </label>
                <span className="text-xs text-zinc-500">
                  {selectedCount} de {transactions.length}
                </span>
              </div>

              {/* Transaction list */}
              <div className="space-y-1.5 max-h-[45vh] overflow-y-auto">
                {transactions.map((tx, idx) => (
                  <div
                    key={idx}
                    className={cn(
                      "flex items-center gap-2.5 p-2.5 rounded-lg border transition-colors",
                      tx.selected
                        ? "border-zinc-200 dark:border-zinc-700 bg-white dark:bg-surface-card"
                        : "border-transparent bg-zinc-50 dark:bg-zinc-900/50 opacity-60"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={tx.selected}
                      onChange={() => toggleTransaction(idx)}
                      className="rounded border-zinc-300 dark:border-zinc-600 text-primary-500 focus:ring-primary-500 flex-shrink-0"
                    />

                    <span className="text-base flex-shrink-0">{tx.suggestedEmoji || "📦"}</span>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm text-zinc-800 dark:text-zinc-100 truncate">
                          {tx.description}
                        </p>
                        {tx.isDuplicate && (
                          <span className="flex-shrink-0 px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            Duplicata
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-zinc-400">
                          {formatDateBR(tx.date)}
                        </span>
                        {/* Category selector */}
                        <div className="relative">
                          <select
                            value={tx.suggestedCategoryId || ""}
                            onChange={(e) => updateCategory(idx, e.target.value)}
                            className="text-[11px] text-zinc-500 bg-transparent border-none p-0 pr-4 cursor-pointer focus:ring-0 appearance-none"
                          >
                            {tx.suggestedCategoryId && (
                              <option value={tx.suggestedCategoryId}>
                                {tx.suggestedEmoji} {tx.suggestedCategoryName}
                              </option>
                            )}
                            {categories
                              .filter((c) => c.id !== tx.suggestedCategoryId)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.emoji} {c.name}
                                </option>
                              ))}
                          </select>
                          <ChevronDown className="w-3 h-3 text-zinc-400 absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                      </div>
                    </div>

                    <span
                      className={cn(
                        "text-sm font-medium tabular-nums flex-shrink-0",
                        tx.type === "income" ? "text-emerald-500" : "text-red-400"
                      )}
                    >
                      {tx.type === "income" ? "+" : "-"}
                      {formatCurrency(tx.amount)}
                    </span>
                  </div>
                ))}
              </div>

              {error && (
                <div className="flex items-start gap-2 p-3 rounded-lg bg-red-500/10 text-red-500 text-sm">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* Summary bar */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200 dark:border-zinc-800">
                <span className="text-xs text-zinc-500">
                  {selectedCount} selecionadas
                </span>
                <span
                  className={cn(
                    "text-sm font-semibold tabular-nums",
                    selectedTotal >= 0 ? "text-emerald-500" : "text-red-400"
                  )}
                >
                  Total: {selectedTotal >= 0 ? "+" : ""}
                  {formatCurrency(Math.abs(selectedTotal))}
                </span>
              </div>

              {/* Import button */}
              <button
                onClick={handleImport}
                disabled={selectedCount === 0 || importing}
                className={cn(
                  "w-full py-2.5 rounded-xl font-medium text-sm transition-all flex items-center justify-center gap-2",
                  selectedCount > 0 && !importing
                    ? "bg-primary-500 text-white hover:bg-primary-600"
                    : "bg-zinc-200 dark:bg-zinc-800 text-zinc-400 cursor-not-allowed"
                )}
              >
                {importing ? (
                  <>
                    <DotSpinner size="sm" />
                    Importando...
                  </>
                ) : (
                  `Importar ${selectedCount} Transações`
                )}
              </button>
            </div>
          )}

          {/* ── Step 3: Success ── */}
          {step === "success" && (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 rounded-full bg-emerald-500/10 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              </div>

              <div>
                <h3 className="text-lg font-semibold text-zinc-800 dark:text-zinc-100">
                  {importedCount} transações importadas!
                </h3>
                {earnedXp > 0 && (
                  <p className="text-sm text-primary-400 mt-1 font-medium">
                    +{earnedXp} XP
                  </p>
                )}
              </div>

              <button
                onClick={() => {
                  onSuccess();
                  handleClose();
                }}
                className="w-full py-2.5 rounded-xl font-medium text-sm bg-primary-500 text-white hover:bg-primary-600 transition-colors"
              >
                Ver Transações
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Helpers ──

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      // Remove data URL prefix (e.g. "data:text/csv;base64,")
      const base64 = result.includes(",") ? result.split(",")[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatDateBR(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}
