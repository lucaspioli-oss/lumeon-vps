/**
 * Cliente REST do Moodle Web Services + validação do hash do SSO Mobile Launch.
 *
 * Endurecimentos (ver docs/moodle-integration-spec.md, seção "Sync worker" e
 * "Segurança"):
 *  - Timeout explícito por chamada (AbortSignal), default 20s, env MOODLE_REQUEST_TIMEOUT_MS.
 *  - `redirect: "manual"` — um 3xx é BLOQUEADO (MoodleRedirectBlockedError). Sem
 *    isto, um "Moodle" malicioso redirecionaria para 169.254.169.254 e o ssrf-guard,
 *    que só validou o host inicial, seria contornado.
 *  - Retry com backoff (250/500/1000ms, máx 3 tentativas) APENAS para falhas de
 *    rede/timeout/5xx, e APENAS em GET. As wsfunctions usadas são todas de leitura
 *    (GET); POST nunca seria retentado (invariante registrado, não usado hoje).
 *  - O Moodle sinaliza erro de aplicação com HTTP 200 + corpo `{ exception, errorcode }`.
 *    O parser inspeciona o CORPO, não o status. `invalidtoken`/`accessexception`
 *    viram MoodleTokenInvalidError (sinal de token revogado).
 *  - O `wstoken` nunca aparece em mensagens de erro/log (redigido).
 */

import { createHash, timingSafeEqual } from "node:crypto";

const REST_PATH = "/webservice/rest/server.php";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_ATTEMPTS = 3;
const BACKOFF_MS = [250, 500, 1000];
/** Exportado porque o download de arquivo (file-fetch.ts) precisa reconhecer os
 *  MESMOS códigos — o pluginfile devolve o mesmo shape de erro que o REST. */
export const TOKEN_INVALID_CODES = new Set([
  "invalidtoken",
  "accessexception",
  "invalidtokenforuser",
]);

// ── Erros tipados ──────────────────────────────────────────────────────────
export class MoodleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MoodleError";
  }
}
/** Token revogado/ inválido — connection deve ser marcada "invalid_token". */
export class MoodleTokenInvalidError extends MoodleError {
  constructor(public errorcode: string, message: string) {
    super(message);
    this.name = "MoodleTokenInvalidError";
  }
}
/** Exceção de aplicação do Moodle que não é de token. */
export class MoodleApiError extends MoodleError {
  constructor(public errorcode: string, message: string) {
    super(message);
    this.name = "MoodleApiError";
  }
}
export class MoodleTimeoutError extends MoodleError {
  constructor(message = "Tempo de resposta do Moodle excedido.") {
    super(message);
    this.name = "MoodleTimeoutError";
  }
}
export class MoodleRedirectBlockedError extends MoodleError {
  constructor(message = "Moodle respondeu com redirect — bloqueado (prevenção de SSRF).") {
    super(message);
    this.name = "MoodleRedirectBlockedError";
  }
}
export class MoodleHttpError extends MoodleError {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "MoodleHttpError";
  }
}
export class MoodleLaunchValidationError extends MoodleError {
  constructor(message = "Validação de segurança do launch falhou.") {
    super(message);
    this.name = "MoodleLaunchValidationError";
  }
}

function timeoutMs(): number {
  const raw = Number(process.env.MOODLE_REQUEST_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS;
}

function normalizeSiteUrl(siteUrl: string): string {
  return siteUrl.trim().replace(/\/+$/, "");
}

/** Remove o wstoken de uma URL para log/erro seguro. */
function redactToken(url: string): string {
  return url.replace(/(wstoken=)[^&]*/i, "$1<redacted>");
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Detecta o shape de erro de aplicação do Moodle: `{ exception, errorcode, message }`.
 * Lança o erro tipado correspondente. Exportada para teste do parser.
 */
export function throwIfMoodleException(body: unknown): void {
  if (body && typeof body === "object" && "exception" in body) {
    const b = body as { errorcode?: string; message?: string };
    const code = b.errorcode ?? "unknown";
    const msg = b.message ?? "Erro do Moodle";
    if (TOKEN_INVALID_CODES.has(code)) {
      throw new MoodleTokenInvalidError(code, msg);
    }
    throw new MoodleApiError(code, msg);
  }
}

/**
 * Chamada de baixo nível a uma wsfunction do Moodle (GET, leitura).
 *
 * @param siteUrl  base já validada por anti-SSRF pelo chamador (idealmente)
 * @param token    wstoken bruto (decifrado)
 * @param wsfunction  ex. "core_webservice_get_site_info"
 * @param params   parâmetros escalares da função
 */
export async function callMoodle<T = unknown>(
  siteUrl: string,
  token: string,
  wsfunction: string,
  params: Record<string, string | number> = {},
): Promise<T> {
  const base = normalizeSiteUrl(siteUrl);
  const qs = new URLSearchParams({
    wstoken: token,
    wsfunction,
    moodlewsrestformat: "json",
  });
  for (const [k, v] of Object.entries(params)) qs.set(k, String(v));
  const url = `${base}${REST_PATH}?${qs.toString()}`;

  let lastErr: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(BACKOFF_MS[attempt - 1] ?? 1000);
    try {
      const res = await fetch(url, {
        method: "GET",
        redirect: "manual", // SSRF: não seguir redirect para destino não validado
        signal: AbortSignal.timeout(timeoutMs()),
        headers: { Accept: "application/json" },
      });

      // redirect manual → status 3xx (ou "opaqueredirect" em alguns runtimes)
      if (res.status >= 300 && res.status < 400) {
        throw new MoodleRedirectBlockedError();
      }
      if (res.status >= 500) {
        // 5xx é retentável
        lastErr = new MoodleHttpError(res.status, `Moodle respondeu ${res.status}`);
        continue;
      }
      if (!res.ok) {
        // 4xx (não-5xx) não é retentável
        throw new MoodleHttpError(res.status, `Moodle respondeu ${res.status}`);
      }

      const json = (await res.json()) as unknown;
      throwIfMoodleException(json); // inspeciona o CORPO (Moodle devolve 200 em erro)
      return json as T;
    } catch (err) {
      // Erros tipados não-retentáveis: propagam imediatamente.
      if (
        err instanceof MoodleRedirectBlockedError ||
        err instanceof MoodleTokenInvalidError ||
        err instanceof MoodleApiError ||
        (err instanceof MoodleHttpError && err.status < 500)
      ) {
        throw err;
      }
      // Timeout do AbortSignal.timeout → DOMException name "TimeoutError"/"AbortError"
      if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) {
        lastErr = new MoodleTimeoutError();
        continue; // timeout é retentável (GET idempotente)
      }
      // Erro de rede (fetch rejeitou) → retentável
      lastErr = err;
    }
  }

  if (lastErr instanceof MoodleError) throw lastErr;
  throw new MoodleError(
    `Falha ao contatar o Moodle após ${MAX_ATTEMPTS} tentativas: ${
      lastErr instanceof Error ? lastErr.message : "erro desconhecido"
    } (${redactToken(url)})`,
  );
}

// ── Wrappers das 4 wsfunctions + site info ───────────────────────────────────

export interface MoodleSiteInfo {
  sitename: string;
  username: string;
  userid: number;
  siteurl: string;
  release?: string;
  functions?: Array<{ name: string; version: string }>;
}

export function getSiteInfo(siteUrl: string, token: string): Promise<MoodleSiteInfo> {
  return callMoodle<MoodleSiteInfo>(siteUrl, token, "core_webservice_get_site_info");
}

export function getUsersCourses(
  siteUrl: string,
  token: string,
  userid: number,
): Promise<unknown[]> {
  return callMoodle<unknown[]>(siteUrl, token, "core_enrol_get_users_courses", { userid });
}

export function getCourseContents(
  siteUrl: string,
  token: string,
  courseid: number,
): Promise<unknown[]> {
  // includestealthmodules=1: cursos no formato "menu/abas" escondem os módulos reais
  // (resource/quiz) da página e os expõem só via links dentro de labels. Sem esta opção,
  // core_course_get_contents filtra esses módulos stealth e materiais/atividades vêm
  // vazios (ver PMI3926). Backward-compatible: cursos sem stealth não mudam o retorno.
  return callMoodle<unknown[]>(siteUrl, token, "core_course_get_contents", {
    courseid,
    "options[0][name]": "includestealthmodules",
    "options[0][value]": 1,
  });
}

export function getCalendarEvents(
  siteUrl: string,
  token: string,
  timesortfrom: number,
): Promise<unknown> {
  return callMoodle(siteUrl, token, "core_calendar_get_action_events_by_timesort", {
    timesortfrom,
  });
}

export function getGradeItems(
  siteUrl: string,
  token: string,
  courseid: number,
  userid: number,
): Promise<unknown> {
  return callMoodle(siteUrl, token, "gradereport_user_get_grade_items", { courseid, userid });
}

// ── Validação do hash do SSO Mobile Launch ───────────────────────────────────

/**
 * Valida o callback do Moodle Mobile SSO Launch, confirma o token e devolve a
 * identidade canônica do site.
 *
 * Algoritmo confirmado contra o código-fonte oficial do Moodle
 * (`public/admin/tool/mobile/launch.php`, branch main):
 *
 *   $siteid   = md5($CFG->wwwroot . $passport);   // MD5, sem separador no input
 *   $apptoken = $siteid . ':::' . $token->token . ':::' . $privatetoken;
 *   $apptoken = base64_encode($apptoken);
 *
 * Ou seja: o PRIMEIRO campo do base64 É o siteid (uma única hash MD5) — não existe
 * hash de assinatura separado. Validamos recomputando o mesmo MD5.
 *
 * Passos:
 *   1. base64decode(encodedToken).split(":::") → [receivedSiteid, token, privateToken?]
 *   2. getSiteInfo(siteUrl, token) — usa o token recém-recebido como wstoken. Isto
 *      também devolve o `wwwroot` CANÔNICO do Moodle (`siteinfo.siteurl`), que é o que
 *      o Moodle usou no MD5. Validar contra o `siteUrl` digitado pelo usuário seria
 *      frágil (trailing slash, www., subdir, porta divergem) e quebraria conexões
 *      reais. O custo de 1 chamada extra compra robustez contra qualquer instância.
 *   3. expectedSiteid = md5(siteinfo.siteurl + passport)
 *   4. timingSafeEqual(hex(receivedSiteid), hex(expectedSiteid))  // constant-time
 *
 * @throws MoodleLaunchValidationError se o formato ou o siteid não baterem.
 * @throws MoodleTokenInvalidError se o token recebido já não for válido (getSiteInfo).
 */
export async function validateLaunchHash(
  encodedToken: string,
  passport: string | number,
  siteUrl: string,
): Promise<{ token: string; privateToken: string | null; siteInfo: MoodleSiteInfo }> {
  let decoded: string;
  try {
    decoded = Buffer.from(encodedToken, "base64").toString("utf8");
  } catch {
    throw new MoodleLaunchValidationError("encodedToken não é base64 válido.");
  }

  const parts = decoded.split(":::");
  if (parts.length < 2 || !parts[0] || !parts[1]) {
    throw new MoodleLaunchValidationError("Formato do token de launch inválido.");
  }
  const [receivedSiteid, token, privateToken] = parts;

  // Confirma o token e obtém o wwwroot canônico que o Moodle usou no MD5.
  const siteInfo = await getSiteInfo(siteUrl, token);

  const expectedSiteid = createHash("md5").update(`${siteInfo.siteurl}${passport}`).digest("hex");

  // Compara em tempo constante. Buffers hex de 16 bytes (md5). Hex inválido ou
  // tamanho divergente → mismatch (timingSafeEqual exige mesmo comprimento).
  const a = Buffer.from(receivedSiteid, "hex");
  const b = Buffer.from(expectedSiteid, "hex");
  if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new MoodleLaunchValidationError();
  }

  return { token, privateToken: privateToken ?? null, siteInfo };
}
