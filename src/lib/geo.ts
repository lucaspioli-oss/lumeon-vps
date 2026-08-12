/**
 * Detecção de país do visitante por IP, p/ localização de preço nas landing pages.
 *
 * O site roda atrás de nginx puro (sem Cloudflare), então não há header de geo
 * pronto — resolvemos via API grátis sem chave (ipwho.is), com cache em memória
 * e timeout curto. Qualquer falha retorna `null` → a LP cai pro preço-base.
 * Nunca bloqueia nem quebra o render.
 */

type HeaderLike = { get(name: string): string | null };

// Cache por IP no processo (TTL 12h). Geo de um IP praticamente não muda no dia.
const TTL_MS = 12 * 60 * 60 * 1000;
const cache = new Map<string, { country: string | null; exp: number }>();

function nowMs(): number {
  return new Date().getTime();
}

/** Extrai o IP do cliente dos headers de proxy (nginx → x-forwarded-for). */
function clientIp(h: HeaderLike): string | null {
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return h.get("x-real-ip") || null;
}

/** IPs locais/privados não têm geo — não vale chamar a API. */
function isPrivateIp(ip: string): boolean {
  return (
    ip === "::1" ||
    ip.startsWith("127.") ||
    ip.startsWith("10.") ||
    ip.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    ip.startsWith("fc") ||
    ip.startsWith("fd")
  );
}

/**
 * Resolve o código de país ISO alpha-2 do visitante (ex.: "MX"), ou `null`.
 * Resultado cacheado por IP; falha/timeout → null (degradação graciosa).
 */
export async function detectCountry(h: HeaderLike): Promise<string | null> {
  const ip = clientIp(h);
  if (!ip || isPrivateIp(ip)) return null;

  const hit = cache.get(ip);
  if (hit && hit.exp > nowMs()) return hit.country;

  let country: string | null = null;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}?fields=success,country_code`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const json = (await res.json()) as { success?: boolean; country_code?: string };
      if (json.success && typeof json.country_code === "string" && json.country_code.length === 2) {
        country = json.country_code.toUpperCase();
      }
    }
  } catch {
    country = null; // timeout/erro de rede → degrada
  }

  cache.set(ip, { country, exp: nowMs() + TTL_MS });
  if (cache.size > 5000) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  return country;
}
