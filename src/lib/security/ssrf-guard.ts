/**
 * Guard anti-SSRF para URLs fornecidas pelo usuário (integração Moodle: /discover
 * e /connections recebem um `siteUrl` arbitrário).
 *
 * Sem isto, um atacante aponta o `siteUrl` para `http://169.254.169.254/...`
 * (metadata service de cloud) ou para a rede interna da VPS e usa o servidor como
 * proxy. O guard:
 *   1. Exige `https:`.
 *   2. Resolve o host por DNS e bloqueia se QUALQUER IP resolvido cair em faixa
 *      privada/reservada (IPv4 e IPv6, incluindo IPv4-mapped IPv6).
 *
 * Limitação consciente do MVP (ver docs/moodle-integration-spec.md): não há
 * mitigação a DNS rebinding (TTL=0 devolvendo IP diferente entre o lookup do guard
 * e o do fetch). Risco aceito — o atacante precisaria controlar o DNS de uma URL
 * que o próprio usuário digitou. Para fechar isso na v2: fixar o IP resolvido e
 * conectar a ele (pinning).
 */

import { lookup } from "node:dns/promises";

export class SsrfBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SsrfBlockedError";
  }
}

/** Converte um IPv4 "a.b.c.d" em inteiro de 32 bits. Retorna null se malformado. */
function ipv4ToInt(ip: string): number | null {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some((o) => o > 255)) return null;
  return ((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3];
}

/** [base CIDR, prefixo] → testa se `ipInt` pertence ao bloco. */
function inCidr(ipInt: number, baseIp: string, prefix: number): boolean {
  const base = ipv4ToInt(baseIp);
  if (base === null) return false;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (ipInt & mask) === (base & mask);
}

// Faixas IPv4 privadas/reservadas que NUNCA devem ser alvo de fetch externo.
const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // privado
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local (metadata de cloud!)
  ["172.16.0.0", 12], // privado
  ["192.168.0.0", 16], // privado
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reservado
];

function isBlockedV4(ip: string): boolean {
  const ipInt = ipv4ToInt(ip);
  if (ipInt === null) return false;
  return BLOCKED_V4.some(([base, prefix]) => inCidr(ipInt, base, prefix));
}

/**
 * Classifica um IP (v4 ou v6) como bloqueado. Pura e exportada para teste.
 *
 * Cobre, em IPv6: `::1/128` (loopback), `::/128` (unspecified), `fc00::/7` (ULA),
 * `fe80::/10` (link-local) e — CRÍTICO — `::ffff:0:0/96` (IPv4-mapped), que extrai
 * o IPv4 embutido e o re-testa contra as faixas IPv4. Sem isso,
 * `::ffff:127.0.0.1` escaparia tanto do filtro IPv4 puro quanto do IPv6 privado.
 */
export function isBlockedIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();

  // IPv4 puro
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return isBlockedV4(ip);

  // IPv4-mapped IPv6: ::ffff:a.b.c.d  ou  ::ffff:7f00:1 (forma hex)
  const mappedDotted = ip.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mappedDotted) return isBlockedV4(mappedDotted[1]);
  const mappedHex = ip.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    const v4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
    return isBlockedV4(v4);
  }

  // IPv6 nativo
  if (ip === "::1" || ip === "::") return true; // loopback / unspecified
  if (ip.startsWith("fe80") || ip.startsWith("fe9") || ip.startsWith("fea") || ip.startsWith("feb")) {
    return true; // fe80::/10 (link-local)
  }
  // fc00::/7 → primeiro byte 0xfc ou 0xfd (ULA)
  if (ip.startsWith("fc") || ip.startsWith("fd")) return true;

  // 2001:db8::/32 (documentation) e endereços públicos passam.
  return false;
}

/**
 * Valida e normaliza um `siteUrl` fornecido pelo usuário, resolvendo DNS e
 * bloqueando destinos privados/reservados.
 *
 * @returns objeto com a URL normalizada (https, host minúsculo, sem trailing
 *   slash, sem query) e os IPs resolvidos.
 * @throws SsrfBlockedError em protocolo != https, host inválido, falha de DNS, ou
 *   IP em faixa bloqueada.
 */
export async function assertSafeUrl(
  input: string,
): Promise<{ normalizedUrl: string; host: string; addresses: string[] }> {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new SsrfBlockedError("URL inválida.");
  }
  if (url.protocol !== "https:") {
    throw new SsrfBlockedError("Apenas https é permitido.");
  }
  const host = url.hostname.toLowerCase();
  if (!host) throw new SsrfBlockedError("Host ausente na URL.");

  // Se o host já for um IP literal, valida direto.
  if (isBlockedIp(host)) {
    throw new SsrfBlockedError("Destino aponta para faixa de IP privada/reservada.");
  }

  let addresses: string[];
  try {
    const records = await lookup(host, { all: true });
    addresses = records.map((r) => r.address);
  } catch {
    throw new SsrfBlockedError("Não foi possível resolver o host.");
  }
  if (addresses.length === 0) {
    throw new SsrfBlockedError("Host não resolveu para nenhum endereço.");
  }
  for (const addr of addresses) {
    if (isBlockedIp(addr)) {
      throw new SsrfBlockedError("Destino resolve para faixa de IP privada/reservada.");
    }
  }

  const normalizedUrl = `https://${host}${url.port ? `:${url.port}` : ""}${url.pathname.replace(/\/$/, "")}`;
  return { normalizedUrl, host, addresses };
}
