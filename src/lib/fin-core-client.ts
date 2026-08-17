/**
 * Cliente do fin-core (serviço de finanças em 127.0.0.1:3140).
 *
 * O Lumeon é o BFF da carteira: ele tem a sessão do usuário e é o único que
 * pode falar com o domínio `/vault/v1` — que não tem `location` no nginx e é
 * alcançável só por loopback. O Flutter nunca fala com o fin-core direto:
 * ele carrega sessão, não API key, e chave embutida em binário mobile é chave
 * publicada.
 *
 * ⚠️ A autenticação aqui é o header `X-API-Key`. `Authorization: Bearer` é
 * exclusivo das rotas de job do fin-core (CRON_SECRET) — trocar os dois devolve
 * 401 "Chave de API ausente ou malformada".
 *
 * Nenhuma função lança: o erro vira valor tipado, para o chamador decidir entre
 * degradar para o cache e mostrar aviso. É o mesmo espírito do `fx.ts` — nunca
 * quebrar o consumidor — mas COM timeout, que o `fx.ts` não tem: aqui o padrão
 * copiado é o do `geo.ts` (AbortController + setTimeout + clearTimeout).
 */

const BASE_URL = process.env.FIN_CORE_URL || "http://127.0.0.1:3140";

/** Leitura é rápida (loopback); 5 s já é folga generosa. */
const READ_TIMEOUT_MS = 5_000;

/**
 * Upload de nota é CPU-bound: o parser é geométrico sobre os glifos do PDF e
 * ainda refaz o fold das posições. 30 s cobre o pior caso observado com margem.
 */
const UPLOAD_TIMEOUT_MS = 30_000;

// ---------------------------------------------------------------------------
// Tipos do contrato (espelham o que o fin-core devolve)
// ---------------------------------------------------------------------------

export interface FinCorePosition {
  rawTicker: string;
  instrumentId: string | null;
  ticker: string | null;
  isin: string | null;
  assetClass: string;
  product: string | null;
  broker: string | null;
  currency: string;
  quantity: number;
  avgPrice: number;
  investedAmount: number;
  realizedPnl: number;
  incomeReceived: number;
  /** `null` quando o papel não casou com o cadastro — NUNCA 0. */
  lastPrice: number | null;
  lastPriceDate: string | null;
  priceStale: boolean;
  priceSource: string | null;
  /** `null` quando não há preço, ou quando a posição está fechada. */
  marketValue: number | null;
  unrealizedPnl: number | null;
  unrealizedPnlPercent: number | null;
  closedAt: string | null;
  rebuiltAt: string;
}

export interface FinCoreTotals {
  invested: number;
  realizedPnl: number;
  incomeReceived: number;
  openPositions: number;
  /** Inclui as importadas com divergência: elas ESTÃO na carteira. */
  importedNotes: number;
  /** Subconjunto de `importedNotes` com diferença de centavos no rodapé. */
  notesWithDivergence?: number;
  notesNeedingReview: number;
  marketValue: number | null;
  /** `false` = o valor de mercado não cobre a carteira inteira. */
  marketValueComplete: boolean;
  pricedPositions: number;
  unpricedPositions: number;
  stalePositions: number;
  unrealizedPnl: number | null;
  unrealizedPnlPercent: number | null;
}

export interface FinCorePositionsResponse {
  subjectId: string;
  asOf: string;
  currency: string;
  totals: FinCoreTotals;
  positions: FinCorePosition[];
}

export interface FinCoreNote {
  id: string;
  broker: string | null;
  brokerName: string | null;
  noteNumber: string | null;
  tradeDate: string | null;
  settlementDate: string | null;
  status: string;
  layoutId: string | null;
  tradeCount: number;
  netOperations: number | null;
  netSettlement: number | null;
  totalCost: number | null;
  checksumDelta: number | null;
}

export interface FinCoreChecksumIssue {
  check: string;
  printed: number | null;
  computed: number | null;
  delta: number | null;
}

/**
 * O que aconteceu com UMA nota.
 *
 * `imported_with_divergence`: a nota ENTROU na carteira e carrega uma diferença
 * de centavos que a própria nota tem no rodapé (taxas, "Líquido para"). As
 * operações fecharam — o que não fecha é a aritmética de custo do documento, e
 * recusar a nota inteira por isso perderia o fato para preservar a régua.
 */
export type NoteResultStatus =
  | "imported"
  | "imported_with_divergence"
  | "duplicate"
  | "needs_review";

export interface NoteResult {
  status: NoteResultStatus;
  note: FinCoreNote;
  identityLinked?: boolean;
  quarantined?: boolean;
  issues?: FinCoreChecksumIssue[];
}

/**
 * O resultado do ARQUIVO enviado.
 *
 * ⚠️ Um PDF de corretora quase nunca é uma nota só: o histórico vem em lote, 2 a
 * 7 notas por arquivo. Por isso `notes` é a resposta de verdade — os campos de
 * topo (`status`, `note`) são o formato antigo, preservado para o caso de uma
 * nota só.
 */
export interface NoteImportOutcome {
  status: NoteResultStatus;
  note: FinCoreNote;
  identityLinked?: boolean;
  quarantined?: boolean;
  issues?: FinCoreChecksumIssue[];
  /** Quantas notas o arquivo continha. */
  noteCount?: number;
  notes?: NoteResult[];
}

/** As notas do arquivo, com o formato antigo como fallback de uma nota só. */
export function notesOf(outcome: NoteImportOutcome): NoteResult[] {
  if (outcome.notes?.length) return outcome.notes;
  return [
    {
      status: outcome.status,
      note: outcome.note,
      identityLinked: outcome.identityLinked,
      quarantined: outcome.quarantined,
      issues: outcome.issues,
    },
  ];
}

/** A nota entrou na carteira — com ou sem divergência de rodapé. */
export function entered(status: NoteResultStatus): boolean {
  return status === "imported" || status === "imported_with_divergence";
}

/**
 * Erro do fin-core preservando o `code` estável. A UI traduz pelo código, não
 * pela mensagem: `NOTE_PARSE_FAILED` e `NOTE_SUBJECT_MISMATCH` pedem instruções
 * diferentes ao usuário, e a mensagem do serviço é técnica demais para a tela.
 */
export interface FinCoreError {
  code: string;
  message: string;
  status: number;
}

export type FinCoreResult<T> = { ok: true; data: T } | { ok: false; error: FinCoreError };

function err(code: string, message: string, status = 0): { ok: false; error: FinCoreError } {
  return { ok: false, error: { code, message, status } };
}

/** A chave só existe em produção; sem ela o módulo inteiro fica indisponível. */
export function finCoreConfigured(): boolean {
  return Boolean(process.env.FIN_CORE_API_KEY);
}

// ---------------------------------------------------------------------------
// Transporte
// ---------------------------------------------------------------------------

interface RequestOptions {
  method?: "GET" | "POST";
  body?: BodyInit;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<FinCoreResult<T>> {
  const apiKey = process.env.FIN_CORE_API_KEY;
  if (!apiKey) {
    return err("FIN_CORE_NOT_CONFIGURED", "FIN_CORE_API_KEY ausente no ambiente.");
  }

  const { method = "GET", body, timeoutMs = READ_TIMEOUT_MS } = options;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = { "X-API-Key": apiKey };
    // FormData define o próprio Content-Type com o boundary; sobrescrever quebra
    // o parse do multipart do outro lado.
    if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";

    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: ctrl.signal,
    });

    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      return err("FIN_CORE_BAD_RESPONSE", "Resposta ilegível do serviço de finanças.", res.status);
    }

    if (!res.ok) {
      const payload = json as { error?: { code?: string; message?: string } } | null;
      return err(
        payload?.error?.code || "FIN_CORE_ERROR",
        payload?.error?.message || `Serviço de finanças respondeu ${res.status}.`,
        res.status,
      );
    }

    return { ok: true, data: json as T };
  } catch (error) {
    // AbortError (timeout) e erro de rede caem aqui. O chamador degrada para o
    // cache; não faz sentido distinguir os dois na tela.
    const aborted = error instanceof Error && error.name === "AbortError";
    return err(
      aborted ? "FIN_CORE_TIMEOUT" : "FIN_CORE_UNREACHABLE",
      aborted
        ? "O serviço de finanças demorou demais para responder."
        : "Não foi possível falar com o serviço de finanças.",
    );
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Operações
// ---------------------------------------------------------------------------

/**
 * Cria (ou recupera) o titular no fin-core. Idempotente por
 * `(tenant, externalRef)` — pode ser chamado à vontade.
 *
 * ⚠️ `externalRef` é o `User.id` do Lumeon, um identificador OPACO. Nunca
 * e-mail, nunca CPF: este campo é indexado e aparece em consulta.
 */
export async function ensureSubject(userId: string): Promise<FinCoreResult<{ id: string }>> {
  return request<{ id: string }>("/vault/v1/subjects", {
    method: "POST",
    body: JSON.stringify({ externalRef: userId }),
  });
}

/** Posições calculadas + agregados, já marcados a mercado. */
export async function getPositions(
  subjectId: string,
): Promise<FinCoreResult<FinCorePositionsResponse>> {
  // includeClosed=true: posição zerada carrega lucro realizado e proventos, que
  // são acumulados históricos — escondê-la faria o lucro sumir no dia da venda.
  return request<FinCorePositionsResponse>(
    `/vault/v1/subjects/${encodeURIComponent(subjectId)}/positions?includeClosed=true`,
  );
}

/**
 * Aviso do fold — o que o cálculo teve de assumir para conseguir seguir.
 *
 * O caso que importa é `SELL_EXCEEDS_POSITION`: uma venda cuja compra não está
 * entre as notas importadas. O fold trata o excedente com **custo zero**, e o
 * lucro realizado sai inflado. É verdade aritmética e mentira contábil — a tela
 * precisa dizer que faltam notas, senão o número mente para cima.
 */
export interface FoldWarning {
  key: string;
  /**
   * O papel como se lê ("FERBASA PN"). `key` é chave técnica e vira
   * `ID:cmss1p...` quando o instrumento foi resolvido — ilegível na tela.
   * Ausente nos avisos gravados antes desta mudança.
   */
  label?: string;
  date: string;
  code: string;
  message: string;
  /** Quantidade vendida a mais do que havia, em `SELL_EXCEEDS_POSITION`. */
  missingQuantity?: number;
}

/**
 * Reconstrói as posições e devolve os avisos do fold.
 *
 * Existe separada de `refreshValuation` porque `rebuildWithEvents` — o caminho
 * que a remarcação usa por dentro — DESCARTA os warnings. Esta é a única rota
 * do fin-core que os expõe.
 *
 * ⚠️ Chamar ANTES de `refreshValuation`: o rebuild reescreve a tabela de
 * posições sem as colunas de preço, então rodá-lo depois deixaria o retrato
 * gravado no fin-core desmarcado.
 */
export async function rebuildPositions(
  subjectId: string,
): Promise<FinCoreResult<{ warnings: FoldWarning[] }>> {
  return request<{ warnings: FoldWarning[] }>(
    `/vault/v1/subjects/${encodeURIComponent(subjectId)}/rebuild`,
    { method: "POST", timeoutMs: UPLOAD_TIMEOUT_MS },
  );
}

/**
 * Resolve os papéis contra o cadastro e remarca a carteira.
 *
 * Vale a pena chamar logo após importar uma nota: o papel recém-chegado ainda
 * não passou pelo job da madrugada, e sem isso apareceria sem cotação.
 */
export async function refreshValuation(subjectId: string): Promise<FinCoreResult<unknown>> {
  return request(`/vault/v1/subjects/${encodeURIComponent(subjectId)}/refresh-valuation`, {
    method: "POST",
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
}

/**
 * Envia o PDF da nota de corretagem.
 *
 * O arquivo passa em memória e não é gravado em disco pelo Lumeon em momento
 * algum — nem aqui, nem na rota que chama esta função. Do outro lado, o
 * fin-core também o descarta no caminho feliz; só nota que falha no checksum
 * vai para quarentena cifrada, para permitir revisão.
 */
export async function uploadNote(
  subjectId: string,
  bytes: Uint8Array,
  filename: string,
): Promise<FinCoreResult<NoteImportOutcome>> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(bytes)], { type: "application/pdf" }), filename);

  return request<NoteImportOutcome>(
    `/vault/v1/subjects/${encodeURIComponent(subjectId)}/notes`,
    { method: "POST", body: form, timeoutMs: UPLOAD_TIMEOUT_MS },
  );
}
