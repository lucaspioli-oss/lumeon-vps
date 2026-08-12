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

const DEFAULT_TIMEOUT_MS = 25_000;
const DEFAULT_MAX_BYTES = 20 * 1024 * 1024; // ~20MB
const DEFAULT_MAX_REDIRECTS = 3;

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
    return {
      buffer,
      mimeType: res.headers.get("content-type"),
      fileName: filenameFromDisposition(res.headers.get("content-disposition")),
      bytes: buffer.byteLength,
    };
  }
}
