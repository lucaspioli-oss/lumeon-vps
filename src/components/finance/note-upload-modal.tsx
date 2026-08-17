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
 *
 * ⚠️ **Cada arquivo contém N notas.** O PDF que a corretora entrega traz o
 * período inteiro — 2, 5, 7 notas. Por isso a linha da fila é um ARQUIVO com um
 * resultado por nota dentro, e não um par arquivo↔nota. Tratar arquivo como nota
 * foi o que fez a tela dizer "não fechou a conferência" para um documento que
 * estava perfeitamente correto.
 */

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { X, Upload, FileText, Check, AlertTriangle, CircleSlash, ShieldAlert } from "lucide-react";
import { DotSpinner } from "@/components/ui/dot-spinner";
import { useEscapeKey } from "@/hooks/use-escape-key";

const MAX_BYTES = 10 * 1024 * 1024;

/** Status do ARQUIVO — agregado do que aconteceu com as notas dele. */
type ItemStatus =
  | "pending"
  | "sending"
  | "imported"
  | "divergent"
  | "partial"
  | "duplicate"
  | "needs_review"
  | "failed";

type NoteStatus = "imported" | "imported_with_divergence" | "duplicate" | "needs_review";

interface NoteLine {
  status: NoteStatus;
  number: string;
  tradeCount: number;
  detail?: string;
}

interface QueueItem {
  file: File;
  status: ItemStatus;
  detail?: string;
  /** Uma entrada por nota do arquivo. */
  notes?: NoteLine[];
}

interface ApiNote {
  brokerName?: string | null;
  broker?: string | null;
  noteNumber?: string | null;
  tradeCount?: number;
  checksumDelta?: number | null;
}

interface ApiNoteResult {
  status: NoteStatus;
  note?: ApiNote;
  issues?: Array<{ check: string; printed: number | null; computed: number | null; delta: number | null }>;
}

interface NoteImportResponse {
  result?: ApiNoteResult & {
    noteCount?: number;
    notes?: ApiNoteResult[];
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
      let notes: NoteLine[] | undefined;

      try {
        const res = await fetch("/api/finance/investments/notes", {
          method: "POST",
          body: form,
        });
        const json: NoteImportResponse = await res.json();

        if (res.ok && json.result) {
          // `notes` é a resposta do arquivo; o objeto de topo é o formato de uma
          // nota só, mantido por compatibilidade.
          const results: ApiNoteResult[] = json.result.notes?.length
            ? json.result.notes
            : [json.result];

          notes = results.map((r) => describeNote(r, t));

          const entered = notes.filter(
            (n) => n.status === "imported" || n.status === "imported_with_divergence",
          ).length;
          const review = notes.filter((n) => n.status === "needs_review").length;
          const divergent = notes.filter((n) => n.status === "imported_with_divergence").length;

          if (entered > 0) anyImported = true;

          if (entered > 0 && review > 0) status = "partial";
          else if (review > 0) status = "needs_review";
          else if (entered > 0) status = divergent > 0 ? "divergent" : "imported";
          else status = "duplicate";

          // Com uma nota só, o detalhe dela É o detalhe do arquivo — repetir a
          // mesma frase duas vezes seria ruído.
          detail =
            notes.length === 1
              ? notes[0].detail
              : t("upload.fileSummary", {
                  count: notes.length,
                  imported: entered,
                  duplicate: notes.filter((n) => n.status === "duplicate").length,
                  review,
                });
        } else {
          detail = json.error;
        }
      } catch {
        // Rede caiu no meio: marca só esta e segue para a próxima. Abortar a
        // fila inteira faria o usuário reenviar o que já tinha dado certo.
        detail = undefined;
      }

      setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, status, detail, notes } : it)));
    }

    setSending(false);
    setFinished(true);
    if (anyImported) onImported();
  };

  const pending = items.filter((i) => i.status === "pending").length;

  // O resumo conta NOTAS, não arquivos: é a unidade que existe na carteira, e um
  // arquivo com sete notas dentro contado como "1 importado" esconderia seis.
  const allNotes = items.flatMap((i) => i.notes ?? []);
  const imported = allNotes.filter(
    (n) => n.status === "imported" || n.status === "imported_with_divergence",
  ).length;
  const divergent = allNotes.filter((n) => n.status === "imported_with_divergence").length;
  const duplicate = allNotes.filter((n) => n.status === "duplicate").length;
  const failed =
    allNotes.filter((n) => n.status === "needs_review").length +
    items.filter((i) => i.status === "failed").length;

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

                  {/* Uma linha por nota — só quando o arquivo traz mais de uma.
                      É o que torna visível que o PDF do histórico é um lote. */}
                  {item.notes && item.notes.length > 1 && (
                    <ul className="mt-2 space-y-1 border-l border-zinc-800 pl-3 ml-[7px]">
                      {item.notes.map((n, i) => (
                        <li key={`${n.number}-${i}`} className="flex items-baseline gap-2">
                          <span className={`shrink-0 text-[10px] ${noteTone(n.status)}`}>
                            {t(`upload.status.${noteStatusKey(n.status)}`)}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[11px] text-zinc-400">
                            {t("upload.noteLine", { number: n.number, count: n.tradeCount })}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {/* A divergência aparece por extenso mesmo dentro do lote: é a
                      única informação aqui que o usuário talvez precise conferir
                      contra o papel. */}
                  {item.notes && item.notes.length > 1 &&
                    item.notes
                      .filter((n) => n.status !== "imported" && n.status !== "duplicate" && n.detail)
                      .map((n, i) => (
                        <p
                          key={`d-${n.number}-${i}`}
                          className="mt-1.5 pl-[26px] text-[11px] leading-relaxed text-zinc-500"
                        >
                          {t("upload.noteLabel", { number: n.number })} {n.detail}
                        </p>
                      ))}
                </li>
              ))}
            </ul>
          )}

          <p className="text-[11px] text-zinc-600">{t("upload.privacy")}</p>
        </div>

        <div className="relative border-t border-zinc-800/70 p-4">
          {finished ? (
            <>
              <p className="mb-1 text-center text-xs text-zinc-400">
                {t("upload.summary", { imported, duplicate, failed })}
              </p>
              {divergent > 0 && (
                <p className="mb-3 text-center text-[11px] text-amber-300/80">
                  {t("upload.summaryDivergent", { count: divergent })}
                </p>
              )}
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

/**
 * Nome da conferência em linguagem de gente.
 *
 * `liquido_para` é o identificador estável do checksum — bom para log, péssimo
 * na tela. Conferência desconhecida cai no próprio identificador em vez de sumir:
 * um nome feio informa mais que um espaço em branco.
 */
const CHECK_LABELS: Record<string, string> = {
  operacoes_vs_valor_liquido: "operacoesVsValorLiquido",
  total_cblc: "totalCblc",
  total_bovespa: "totalBovespa",
  total_custos: "totalCustos",
  liquido_para: "liquidoPara",
  compras_a_vista: "comprasAVista",
  vendas_a_vista: "vendasAVista",
  valor_das_operacoes: "valorDasOperacoes",
};

function checkLabel(check: string, t: ReturnType<typeof useTranslations>): string {
  const row = /^linha_quantidade_x_preco\[(\d+)\]$/.exec(check);
  if (row) return t("upload.checks.linha", { line: Number(row[1]) });

  const key = CHECK_LABELS[check];
  return key ? t(`upload.checks.${key}`) : check;
}

/**
 * O texto de uma nota do arquivo.
 *
 * ⚠️ `imported_with_divergence` ENTROU na carteira. O texto tem que dizer isso
 * primeiro e a ressalva depois — invertido, o usuário lê "não entrou", que é
 * justamente o mal-entendido que esta tela precisa parar de produzir.
 */
function describeNote(
  r: ApiNoteResult,
  t: ReturnType<typeof useTranslations>,
): NoteLine {
  const number = r.note?.noteNumber || "—";
  const tradeCount = r.note?.tradeCount ?? 0;
  const issue = r.issues?.[0];

  if (r.status === "imported") {
    return {
      status: r.status,
      number,
      tradeCount,
      detail: t("upload.importedDetail", {
        broker: r.note?.brokerName || r.note?.broker || "—",
        number,
        count: tradeCount,
      }),
    };
  }

  if (r.status === "imported_with_divergence") {
    return {
      status: r.status,
      number,
      tradeCount,
      detail: issue
        ? t("upload.divergenceDetail", {
            check: checkLabel(issue.check, t),
            printed: issue.printed ?? 0,
            computed: issue.computed ?? 0,
          })
        : undefined,
    };
  }

  if (r.status === "needs_review") {
    return {
      status: r.status,
      number,
      tradeCount,
      detail: issue
        ? t("upload.reviewDetail", {
            check: checkLabel(issue.check, t),
            printed: issue.printed ?? 0,
            computed: issue.computed ?? 0,
          })
        : undefined,
    };
  }

  return { status: r.status, number, tradeCount };
}

/** `needs_review` vira `needsReview` para casar com a chave do i18n. */
function statusKey(status: ItemStatus): string {
  if (status === "needs_review") return "needsReview";
  if (status === "divergent") return "importedWithDivergence";
  return status;
}

function noteStatusKey(status: NoteStatus): string {
  if (status === "needs_review") return "needsReview";
  if (status === "imported_with_divergence") return "importedWithDivergence";
  return status;
}

function statusTone(status: ItemStatus): string {
  if (status === "imported") return "text-emerald-400";
  // Divergência entrou: verde-amarelado, não vermelho. A cor comunica antes do
  // texto, e vermelho aqui diria "ficou de fora".
  if (status === "divergent") return "text-amber-300";
  if (status === "partial") return "text-amber-300";
  if (status === "duplicate") return "text-zinc-500";
  if (status === "needs_review") return "text-amber-400";
  if (status === "failed") return "text-red-400";
  return "text-zinc-500";
}

function noteTone(status: NoteStatus): string {
  if (status === "imported") return "text-emerald-400";
  if (status === "imported_with_divergence") return "text-amber-300";
  if (status === "needs_review") return "text-amber-400";
  return "text-zinc-600";
}

function StatusIcon({ status }: { status: ItemStatus }) {
  if (status === "sending") return <DotSpinner size="sm" />;
  if (status === "imported") return <Check size={15} className="shrink-0 text-emerald-400" />;
  // Entrou com ressalva: escudo, não triângulo. O triângulo é o símbolo do que
  // ficou de fora, e a distinção entre os dois é a informação principal da tela.
  if (status === "divergent" || status === "partial")
    return <ShieldAlert size={15} className="shrink-0 text-amber-300" />;
  // Duplicata não é erro: é o caso comum de reenviar a mesma pasta de notas.
  if (status === "duplicate") return <CircleSlash size={15} className="shrink-0 text-zinc-600" />;
  if (status === "needs_review")
    return <AlertTriangle size={15} className="shrink-0 text-amber-400" />;
  if (status === "failed") return <AlertTriangle size={15} className="shrink-0 text-red-400" />;
  return <FileText size={15} className="shrink-0 text-zinc-600" />;
}
