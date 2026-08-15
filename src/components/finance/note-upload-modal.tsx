"use client";

/**
 * Envio de notas de corretagem em lote.
 *
 * ⚠️ O backdrop NÃO fecha o modal (regra da casa: modal com X fecha só no X e
 * no ESC). Aqui isso vale duas vezes: um clique fora no meio de uma fila de 40
 * notas descartaria o resultado de tudo que já subiu.
 *
 * O envio é SEQUENCIAL de propósito. O parser do outro lado é geométrico sobre
 * os glifos do PDF, roda em processo único e ainda refaz o fold das posições a
 * cada nota importada — disparar tudo de uma vez só faria as requisições
 * competirem pela mesma CPU e ainda arriscaria o rate limit.
 */

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { X, Upload, FileText, Check, AlertTriangle, CircleSlash } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { useEscapeKey } from "@/hooks/use-escape-key";

const MAX_BYTES = 10 * 1024 * 1024;

type ItemStatus = "pending" | "sending" | "imported" | "duplicate" | "needs_review" | "failed";

interface QueueItem {
  file: File;
  status: ItemStatus;
  detail?: string;
}

interface NoteImportResponse {
  result?: {
    status: "imported" | "duplicate" | "needs_review";
    note?: { brokerName?: string | null; broker?: string | null; noteNumber?: string | null; tradeCount?: number };
    issues?: Array<{ check: string; printed: number | null; computed: number | null }>;
  };
  error?: string;
}

interface Props {
  onClose: () => void;
  /** Chamado quando ao menos uma nota entrou — a tela recarrega a carteira. */
  onImported: () => void;
}

export function NoteUploadModal({ onClose, onImported }: Props) {
  const t = useTranslations("investments");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [sending, setSending] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [finished, setFinished] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Fechar no meio do envio deixaria a fila num estado que ninguém sabe qual é.
  useEscapeKey(() => {
    if (!sending) onClose();
  });

  const addFiles = useCallback((files: FileList | null) => {
    if (!files) return;
    const accepted: QueueItem[] = [];
    for (const file of Array.from(files)) {
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        accepted.push({ file, status: "failed", detail: t("upload.onlyPdf") });
        continue;
      }
      if (file.size > MAX_BYTES) {
        accepted.push({ file, status: "failed", detail: t("upload.tooLarge") });
        continue;
      }
      accepted.push({ file, status: "pending" });
    }
    setItems((prev) => [...prev, ...accepted]);
    setFinished(false);
  }, [t]);

  const send = async () => {
    setSending(true);
    let anyImported = false;

    for (let i = 0; i < items.length; i++) {
      if (items[i].status !== "pending") continue;

      setCursor(i + 1);
      setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, status: "sending" } : it)));

      const form = new FormData();
      form.append("file", items[i].file);

      let status: ItemStatus = "failed";
      let detail: string | undefined;

      try {
        const res = await fetch("/api/finance/investments/notes", {
          method: "POST",
          body: form,
        });
        const json: NoteImportResponse = await res.json();

        if (res.ok && json.result) {
          const r = json.result;
          if (r.status === "imported") {
            status = "imported";
            anyImported = true;
            detail = t("upload.importedDetail", {
              broker: r.note?.brokerName || r.note?.broker || "—",
              number: r.note?.noteNumber || "—",
              count: r.note?.tradeCount ?? 0,
            });
          } else if (r.status === "duplicate") {
            status = "duplicate";
          } else {
            status = "needs_review";
            const issue = r.issues?.[0];
            detail = issue
              ? t("upload.reviewDetail", {
                  check: issue.check,
                  printed: issue.printed ?? 0,
                  computed: issue.computed ?? 0,
                })
              : undefined;
          }
        } else {
          detail = json.error;
        }
      } catch {
        // Rede caiu no meio: marca só esta e segue para a próxima. Abortar a
        // fila inteira faria o usuário reenviar o que já tinha dado certo.
        detail = undefined;
      }

      setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, status, detail } : it)));
    }

    setSending(false);
    setFinished(true);
    if (anyImported) onImported();
  };

  const pending = items.filter((i) => i.status === "pending").length;
  const imported = items.filter((i) => i.status === "imported").length;
  const duplicate = items.filter((i) => i.status === "duplicate").length;
  const failed = items.filter((i) => i.status === "failed" || i.status === "needs_review").length;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center">
      <div className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-zinc-800 bg-zinc-950 sm:rounded-3xl">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl"
        />

        <div className="relative flex items-center justify-between border-b border-zinc-800/70 p-4">
          <h2 className="text-base font-semibold text-zinc-100">{t("upload.title")}</h2>
          <button
            onClick={onClose}
            disabled={sending}
            className="rounded-lg p-1 text-zinc-500 transition-colors hover:bg-zinc-800/60 hover:text-zinc-200 disabled:opacity-40"
            aria-label={t("upload.close")}
          >
            <X size={18} />
          </button>
        </div>

        <div className="relative flex-1 space-y-4 overflow-y-auto p-4">
          <p className="text-xs text-zinc-400">{t("upload.desc")}</p>

          {!sending && !finished && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                addFiles(e.dataTransfer.files);
              }}
              onClick={() => inputRef.current?.click()}
              className={`cursor-pointer rounded-2xl border border-dashed p-6 text-center transition-colors ${
                dragOver
                  ? "border-violet-500 bg-violet-500/10"
                  : "border-zinc-700 bg-zinc-900/40 hover:border-zinc-600"
              }`}
            >
              <Upload className="mx-auto mb-2 text-zinc-500" size={22} />
              <p className="text-sm font-medium text-zinc-200">{t("upload.dragHere")}</p>
              <p className="mt-1 text-xs text-zinc-500">{t("upload.clickToSelect")}</p>
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                multiple
                className="hidden"
                onChange={(e) => {
                  addFiles(e.target.files);
                  // Permite reescolher o mesmo arquivo depois de um erro.
                  e.target.value = "";
                }}
              />
            </div>
          )}

          {items.length > 0 && (
            <ul className="space-y-1.5">
              {items.map((item, idx) => (
                <li
                  key={`${item.file.name}-${idx}`}
                  className="rounded-xl border border-zinc-800/70 bg-zinc-900/40 p-2.5"
                >
                  <div className="flex items-center gap-2.5">
                    <StatusIcon status={item.status} />
                    <span className="min-w-0 flex-1 truncate text-xs text-zinc-300">
                      {item.file.name}
                    </span>
                    <span className={`shrink-0 text-[11px] ${statusTone(item.status)}`}>
                      {t(`upload.status.${statusKey(item.status)}`)}
                    </span>
                  </div>
                  {item.detail && (
                    <p className="mt-1.5 pl-[26px] text-[11px] leading-relaxed text-zinc-500">
                      {item.detail}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-zinc-600">{t("upload.privacy")}</p>
        </div>

        <div className="relative border-t border-zinc-800/70 p-4">
          {finished ? (
            <>
              <p className="mb-3 text-center text-xs text-zinc-400">
                {t("upload.summary", { imported, duplicate, failed })}
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    setItems([]);
                    setFinished(false);
                  }}
                  className="flex-1 rounded-xl border border-zinc-700 px-4 py-2.5 text-sm font-medium text-zinc-300 transition-colors hover:bg-zinc-800/60"
                >
                  {t("upload.addMore")}
                </button>
                <button
                  onClick={onClose}
                  className="flex-1 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500"
                >
                  {t("upload.done")}
                </button>
              </div>
            </>
          ) : (
            <button
              onClick={send}
              disabled={sending || pending === 0}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {sending ? (
                <>
                  <DotSpinner size="sm" />
                  {t("upload.sending", { current: cursor, total: items.length })}
                </>
              ) : (
                `${t("upload.send")}${pending > 0 ? ` · ${t("upload.selected", { count: pending })}` : ""}`
              )}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** `needs_review` vira `needsReview` para casar com a chave do i18n. */
function statusKey(status: ItemStatus): string {
  return status === "needs_review" ? "needsReview" : status;
}

function statusTone(status: ItemStatus): string {
  if (status === "imported") return "text-emerald-400";
  if (status === "duplicate") return "text-zinc-500";
  if (status === "needs_review") return "text-amber-400";
  if (status === "failed") return "text-red-400";
  return "text-zinc-500";
}

function StatusIcon({ status }: { status: ItemStatus }) {
  if (status === "sending") return <DotSpinner size="sm" />;
  if (status === "imported") return <Check size={15} className="shrink-0 text-emerald-400" />;
  // Duplicata não é erro: é o caso comum de reenviar a mesma pasta de notas.
  if (status === "duplicate") return <CircleSlash size={15} className="shrink-0 text-zinc-600" />;
  if (status === "needs_review")
    return <AlertTriangle size={15} className="shrink-0 text-amber-400" />;
  if (status === "failed") return <AlertTriangle size={15} className="shrink-0 text-red-400" />;
  return <FileText size={15} className="shrink-0 text-zinc-600" />;
}
