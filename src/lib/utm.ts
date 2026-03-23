// UTM Attribution — first-touch tracking
const COOKIE_NAME = "lumeon_attr";
const COOKIE_DAYS = 30;

export type UtmData = {
  source?: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
  xcod?: string;
  landedAt?: string;
  landingPage?: string;
};

/** Lê UTMs da URL e salva no cookie (só sobrescreve se vieram UTMs novos) */
export function captureUtms(): UtmData | null {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(window.location.search);
  const source = params.get("utm_source") ?? undefined;
  const medium = params.get("utm_medium") ?? undefined;
  const campaign = params.get("utm_campaign") ?? undefined;
  const content = params.get("utm_content") ?? undefined;
  const term = params.get("utm_term") ?? undefined;
  const xcod = params.get("xcod") ?? undefined;

  // Captura fbclid → constrói _fbc cookie manualmente se não existir
  // Formato: fb.1.{timestamp_ms}.{fbclid}
  const fbclid = params.get("fbclid");
  if (fbclid && !document.cookie.includes("_fbc=")) {
    const fbc = `fb.1.${Date.now()}.${fbclid}`;
    document.cookie = `_fbc=${fbc};max-age=${60 * 60 * 24 * 90};path=/;SameSite=Lax`;
  }

  // Se não tem UTMs na URL, retorna o cookie existente
  if (!source && !medium && !campaign && !xcod) {
    return getUtmCookie();
  }

  const data: UtmData = {
    source,
    medium,
    campaign,
    content,
    term,
    xcod,
    landedAt: new Date().toISOString(),
    landingPage: window.location.pathname,
  };

  setUtmCookie(data);
  return data;
}

/** Lê o cookie de UTM */
export function getUtmCookie(): UtmData | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]*)`)
  );
  if (!match) return null;
  try {
    return JSON.parse(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
}

function setUtmCookie(data: UtmData): void {
  const expires = new Date();
  expires.setDate(expires.getDate() + COOKIE_DAYS);
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(
    JSON.stringify(data)
  )};expires=${expires.toUTCString()};path=/;SameSite=Lax`;
}
