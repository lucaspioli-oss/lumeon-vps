/**
 * Parsing da resposta de `tool_mobile_get_public_config`. `@/`-free → testável.
 *
 * IMPORTANTE (validado contra a USP real, edisciplinas.usp.br): essa config é
 * servida pelo endpoint AJAX `POST /lib/ajax/service.php?info=tool_mobile_get_public_config`
 * (método com `loginrequired:false`), NÃO pelo REST `/webservice/rest/server.php` —
 * o REST exige token e devolve `errorcode:invalidtoken` mesmo num Moodle válido.
 *
 * Shape da resposta AJAX: array `[{ "error": false, "data": { wwwroot, sitename,
 * launchurl, enablemobilewebservice, ... } }]`.
 */

export interface PublicConfig {
  siteName: string | null;
  launchUrl: string | null;
  /** false só quando o site declara explicitamente o mobile desabilitado. */
  mobileEnabled: boolean;
}

/** Retorna a config parseada, ou null se a resposta não for de um Moodle. */
export function parsePublicConfig(raw: unknown): PublicConfig | null {
  const entry = Array.isArray(raw) ? raw[0] : raw;
  if (!entry || typeof entry !== "object") return null;
  const e = entry as Record<string, unknown>;

  // {error:true,...} (AJAX) ou {exception,errorcode} (REST) → não utilizável.
  if (e.error === true || "exception" in e) return null;

  const data = (e.data && typeof e.data === "object" ? e.data : e) as Record<string, unknown>;
  // Um Moodle de verdade traz wwwroot e/ou sitename na config pública.
  if (typeof data.wwwroot !== "string" && typeof data.sitename !== "string") return null;

  const mobileEnabled = data.enablemobilewebservice !== 0 && data.enablemobilewebservice !== false;
  const siteName = typeof data.sitename === "string" ? data.sitename : null;
  const launchUrl = typeof data.launchurl === "string" ? data.launchurl : null;
  return { siteName, launchUrl, mobileEnabled };
}

/**
 * Template de launch que o app preenche trocando `:passport`. Prefere o `launchurl`
 * que o próprio Moodle reporta; cai para o caminho padrão se ausente.
 */
export function buildLaunchTemplate(launchUrl: string | null, normalizedUrl: string): string {
  const base = launchUrl ?? `${normalizedUrl}/admin/tool/mobile/launch.php`;
  return `${base}?service=moodle_mobile_app&passport=:passport&urlscheme=lumeon`;
}
