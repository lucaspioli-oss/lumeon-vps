/**
 * Download binário de um arquivo do Moodle (pluginfile) — Etapa 2 (B2).
 *
 * Por que NÃO reusar `callMoodle` (client.ts): aquele cliente é JSON-only
 * (`moodlewsrestformat=json`, `Accept: application/json`, faz `res.json()`) e BLOQUEIA
 * qualquer 3xx (`redirect:"manual"` → erro). Um arquivo é binário e pluginfile pode
 * redirecionar (rev/stitch). Aqui tratamos redirect manualmente, mas só seguimos se o
 * destino for o MESMO host (mantém a garantia anti-SSRF), e devolvemos Buffer+mime.
 *
 * Endurecimentos (espelham o espírito de client.ts):
 *  - Anti-SSRF: host(fileUrl) DEVE == host(siteUrl). Protocolo http/https apenas.
 *    Redirect só seguido se o Location for o mesmo host (senão bloqueia).
 *  - Limite de bytes (~20MB default) verificado por Content-Length E por streaming
 *    (header pode mentir/faltar) — aborta a leitura ao exceder.
 *  - Timeout por request (AbortSignal.timeout).
 *  - `&token=` (ou `?token=`) anexado à query; o token nunca aparece em mensagens de erro.
 *
 * `@/`-free e com `fetch` injetável → testável sem rede.
 */

import { TOKEN_INVALID_CODES } from "./client";

const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_BYTES = 20 * 1024 * 1024; // ~20MB
const DEFAULT_MAX_REDIRECTS = 3;

/**
 * Teto para tentar desserializar um corpo JSON à procura de erro do Moodle.
 * As respostas de erro têm ~150 bytes; acima disto é um .json legítimo grande e
 * não vale o custo de virar string.
 */
const ERROR_PROBE_MAX_BYTES = 64 * 1024;

/**
 * Teto do proxy de download (abrir o material no app). Slide de faculdade com
 * imagem passa fácil dos 20MB do default — o "Projeto de Sistemas Oceânicos"
 * tem 22MB e batia no limite, com o app mostrando "arquivo muito grande".
 * Aqui o arquivo só TRANSITA (buffer -> resposta), não é parseado, então o
 * custo é RAM momentânea do servidor.
 */
export const DOWNLOAD_MAX_BYTES = 100 * 1024 * 1024; // 100MB
/** 100MB não cabem nos 25s do default numa saída de rede comum. */
export const DOWNLOAD_TIMEOUT_MS = 120_000;

/**
 * Teto do pipeline de IA (Etapa 2). Menor que o do proxy de propósito: aqui o
 * arquivo é PARSEADO (pdf/pptx -> texto) e isso custa CPU e RAM por material.
 * O texto extraído já é truncado em 60k chars (doc-text.ts), então o gasto de
 * token não muda; o que cresce é o parse.
 */
export const AI_MAX_BYTES = 50 * 1024 * 1024; // 50MB
export const AI_TIMEOUT_MS = 60_000;

export class MoodleFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoodleFileError";
  }
}
/** Host do arquivo difere do host do site, ou redirect cross-host (prevenção de SSRF). */
export class MoodleFileSsrfError extends MoodleFileError {
  constructor(message = "Download bloqueado: host do arquivo diverge do site (SSRF).") {
    super(message);
    this.name = "MoodleFileSsrfError";
  }
}
/** Arquivo excede o limite de bytes permitido. */
export class MoodleFileTooLargeError extends MoodleFileError {
  constructor(public maxBytes: number) {
    super(`Arquivo excede o limite de ${maxBytes} bytes.`);
    this.name = "MoodleFileTooLargeError";
  }
}
export class MoodleFileHttpError extends MoodleFileError {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "MoodleFileHttpError";
  }
}
export class MoodleFileTimeoutError extends MoodleFileError {
  constructor(message = "Tempo de resposta do Moodle excedido (download).") {
    super(message);
    this.name = "MoodleFileTimeoutError";
  }
}
/**
 * O Moodle recusou o arquivo por token revogado/sem acesso (`invalidtoken`,
 * `accessexception`…). Sinal de que a connection precisa ser reconectada — o
 * arquivo não volta a abrir sozinho.
 */
export class MoodleFileTokenInvalidError extends MoodleFileError {
  constructor(public errorcode: string, message: string) {
    super(message);
    this.name = "MoodleFileTokenInvalidError";
  }
}
/** Outra exceção de aplicação do Moodle devolvida no lugar do arquivo. */
export class MoodleFileRemoteError extends MoodleFileError {
  constructor(public errorcode: string, message: string) {
    super(message);
    this.name = "MoodleFileRemoteError";
  }
}

export interface FetchedFile {
  buffer: Buffer;
  mimeType: string | null;
  fileName: string | null;
  bytes: number;
}

export interface FetchMoodleFileOptions {
  fetchImpl?: typeof fetch;
  maxBytes?: number;
  timeoutMs?: number;
  maxRedirects?: number;
}

/** hostname normalizado (lowercase), sem porta. null se a URL for inválida. */
export function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Mesmo host (hostname, case-insensitive) entre duas URLs. */
export function sameHost(a: string, b: string): boolean {
  const ha = hostnameOf(a);
  const hb = hostnameOf(b);
  return ha != null && hb != null && ha === hb;
}

/** Anexa o token à query da URL (& se já há query, ? caso contrário). Idempotente-ish:
 *  só adiciona se ainda não há `token=`. */
export function withToken(url: string, token: string): string {
  if (/[?&]token=/.test(url)) return url;
  return url + (url.includes("?") ? "&" : "?") + "token=" + encodeURIComponent(token);
}

/**
 * Detecta o shape de erro do Moodle num corpo que veio no lugar do arquivo.
 *
 * O `webservice/pluginfile.php` sinaliza falha com **HTTP 200 + JSON**
 * `{"error": "...", "errorcode": "invalidtoken", ...}` — mesmo espírito do REST
 * (ver `throwIfMoodleException` em client.ts), que inspeciona o CORPO e não o
 * status. Sem isto, um token revogado fazia o proxy entregar 145 bytes de JSON
 * ao app COMO SE FOSSE o PDF, e o visualizador falhava sem dizer o motivo.
 *
 * Devolve `null` quando o corpo é um JSON legítimo (um material `.json` de
 * verdade continua sendo baixado normalmente) — a detecção exige `errorcode`
 * ou `exception`, não basta ser JSON.
 */
export function moodleFileErrorFromBody(body: string): MoodleFileError | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const b = parsed as { error?: string; errorcode?: string; exception?: string; message?: string };
  if (typeof b.errorcode !== "string" && typeof b.exception !== "string") return null;

  const code = b.errorcode ?? "unknown";
  const msg = b.error ?? b.message ?? "O Moodle recusou o download do arquivo.";
  return TOKEN_INVALID_CODES.has(code)
    ? new MoodleFileTokenInvalidError(code, msg)
    : new MoodleFileRemoteError(code, msg);
}

/** Remove qualquer `token=...` de uma string antes de logar/erro. */
function redact(s: string): string {
  return s.replace(/([?&]token=)[^&\s]*/gi, "$1<redacted>");
}

/** Extrai filename de um header Content-Disposition (filename* ou filename). */
export function filenameFromDisposition(disposition: string | null): string | null {
  if (!disposition) return null;
  const star = /filename\*=(?:UTF-8'')?["']?([^";]+)["']?/i.exec(disposition);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      return star[1];
    }
  }
  const plain = /filename=["']?([^";]+)["']?/i.exec(disposition);
  return plain?.[1] ?? null;
}

/** Lê o corpo como Buffer, abortando se exceder maxBytes (header pode faltar/mentir). */
async function readBodyCapped(res: Response, maxBytes: number): Promise<Buffer> {
  const declared = Number(res.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new MoodleFileTooLargeError(maxBytes);
  }
  if (!res.body) {
    const ab = await res.arrayBuffer();
    if (ab.byteLength > maxBytes) throw new MoodleFileTooLargeError(maxBytes);
    return Buffer.from(ab);
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new MoodleFileTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  }
  return Buffer.concat(chunks);
}

/**
 * Baixa um arquivo do Moodle com anti-SSRF, limite de bytes e timeout.
 *
 * @param siteUrl  base do site (host de referência para o anti-SSRF)
 * @param token    wstoken decifrado (anexado como &token=)
 * @param fileUrl  pluginfile bruto (sem token) — DEVE ser do mesmo host do site
 */
export async function fetchMoodleFile(
  siteUrl: string,
  token: string,
  fileUrl: string,
  opts: FetchMoodleFileOptions = {},
): Promise<FetchedFile> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const maxBytes = opts.maxBytes ?? DEFAULT_MAX_BYTES;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  let redirectsLeft = opts.maxRedirects ?? DEFAULT_MAX_REDIRECTS;

  // Protocolo + anti-SSRF inicial.
  let parsed: URL;
  try {
    parsed = new URL(fileUrl);
  } catch {
    throw new MoodleFileError("URL do arquivo inválida.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new MoodleFileSsrfError("Protocolo não permitido para download.");
  }
  if (!sameHost(fileUrl, siteUrl)) {
    throw new MoodleFileSsrfError();
  }

  let currentUrl = withToken(fileUrl, token);

  for (;;) {
    let res: Response;
    try {
      res = await fetchImpl(currentUrl, {
        method: "GET",
        redirect: "manual", // SSRF: validamos o Location nós mesmos
        signal: AbortSignal.timeout(timeoutMs),
        headers: { Accept: "*/*" },
      });
    } catch (err) {
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        throw new MoodleFileTimeoutError();
      }
      throw new MoodleFileError(
        `Falha de rede no download: ${
          err instanceof Error ? redact(err.message) : "erro desconhecido"
        }`,
      );
    }

    // Redirect manual: só segue se mesmo host e ainda há orçamento.
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get("location");
      if (!location) throw new MoodleFileHttpError(res.status, `Redirect ${res.status} sem Location.`);
      const next = new URL(location, currentUrl).toString();
      if (!sameHost(next, siteUrl)) throw new MoodleFileSsrfError("Redirect para host externo bloqueado.");
      if (redirectsLeft-- <= 0) throw new MoodleFileError("Excesso de redirects no download.");
      currentUrl = withToken(next, token);
      continue;
    }

    if (!res.ok) {
      throw new MoodleFileHttpError(res.status, `Moodle respondeu ${res.status} no download.`);
    }

    const buffer = await readBodyCapped(res, maxBytes);

    // 200 não significa "arquivo": o Moodle devolve erro como JSON com status 200.
    // Exigimos as DUAS condições (content-type JSON *e* `errorcode` no corpo) para
    // não recusar um material `.json` legítimo.
    const contentType = res.headers.get("content-type");
    if (/^\s*application\/json\b/i.test(contentType ?? "") && buffer.byteLength <= ERROR_PROBE_MAX_BYTES) {
      const failure = moodleFileErrorFromBody(buffer.toString("utf8"));
      if (failure) throw failure;
    }

    return {
      buffer,
      mimeType: contentType,
      fileName: filenameFromDisposition(res.headers.get("content-disposition")),
      bytes: buffer.byteLength,
    };
  }
}
