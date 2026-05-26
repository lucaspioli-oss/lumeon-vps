/**
 * Cliente autenticado da App Store Server API.
 *
 * Auth: JWT ES256 assinado com a chave `.p8` do App Store Connect.
 * Docs: https://developer.apple.com/documentation/appstoreserverapi
 *
 * Env vars:
 *   APPLE_IAP_ISSUER_ID   — UUID do Issuer (Account → Keys → Issuer ID)
 *   APPLE_IAP_KEY_ID      — Key ID (10 chars)
 *   APPLE_IAP_PRIVATE_KEY — PEM da .p8 (multi-linha; aceita "\n" literal)
 *   APPLE_IAP_BUNDLE_ID   — fallback "com.lumeonapp"
 *   APPLE_IAP_ENVIRONMENT — "production" | "sandbox" (default "production")
 *
 * Fail-soft: se as envs estão ausentes, as funções lançam `IapApiNotConfiguredError`
 * em runtime — a importação não quebra o build. Caller decide degradar.
 */

import { SignJWT, importPKCS8 } from "jose";
import { IAP_BUNDLE_ID } from "./products";

const PROD_BASE_URL = "https://api.storekit.itunes.apple.com";
const SANDBOX_BASE_URL = "https://api.storekit-sandbox.itunes.apple.com";

const JWT_TTL_SECONDS = 30 * 60; // Apple aceita até 60min; ficamos confortáveis em 30
const JWT_CACHE_TTL_MS = 25 * 60 * 1000;

type AppleEnvironment = "production" | "sandbox";

export class IapApiNotConfiguredError extends Error {
  constructor(missing: string[]) {
    super(`Apple IAP API not configured. Missing env vars: ${missing.join(", ")}`);
    this.name = "IapApiNotConfiguredError";
  }
}

export class IapApiRequestError extends Error {
  status: number;
  body: string;
  constructor(status: number, body: string) {
    super(`Apple IAP API request failed (${status}): ${body.slice(0, 500)}`);
    this.name = "IapApiRequestError";
    this.status = status;
    this.body = body;
  }
}

interface IapApiConfig {
  issuerId: string;
  keyId: string;
  privateKey: string;
  bundleId: string;
  environment: AppleEnvironment;
}

function readConfig(): IapApiConfig {
  const issuerId = process.env.APPLE_IAP_ISSUER_ID;
  const keyId = process.env.APPLE_IAP_KEY_ID;
  const rawPrivateKey = process.env.APPLE_IAP_PRIVATE_KEY;
  const bundleId = process.env.APPLE_IAP_BUNDLE_ID || IAP_BUNDLE_ID;
  const environment = ((process.env.APPLE_IAP_ENVIRONMENT || "production").toLowerCase() === "sandbox"
    ? "sandbox"
    : "production") as AppleEnvironment;

  const missing: string[] = [];
  if (!issuerId) missing.push("APPLE_IAP_ISSUER_ID");
  if (!keyId) missing.push("APPLE_IAP_KEY_ID");
  if (!rawPrivateKey) missing.push("APPLE_IAP_PRIVATE_KEY");
  if (missing.length > 0) {
    throw new IapApiNotConfiguredError(missing);
  }

  // Aceita "\n" literal escapado (forma comum quando .env é uma linha só).
  const privateKey = rawPrivateKey!.includes("\\n")
    ? rawPrivateKey!.replace(/\\n/g, "\n")
    : rawPrivateKey!;

  return {
    issuerId: issuerId!,
    keyId: keyId!,
    privateKey,
    bundleId,
    environment,
  };
}

interface CachedJwt {
  token: string;
  expiresAt: number; // ms
}

let jwtCache: CachedJwt | null = null;

/** Assina (ou retorna do cache) um JWT ES256 para o App Store Server API. */
export async function signAppleApiJwt(): Promise<string> {
  const now = Date.now();
  if (jwtCache && jwtCache.expiresAt > now) {
    return jwtCache.token;
  }

  const config = readConfig();
  const key = await importPKCS8(config.privateKey, "ES256");
  const issuedAt = Math.floor(now / 1000);
  const expiresAt = issuedAt + JWT_TTL_SECONDS;

  const token = await new SignJWT({ bid: config.bundleId })
    .setProtectedHeader({ alg: "ES256", kid: config.keyId, typ: "JWT" })
    .setIssuer(config.issuerId)
    .setIssuedAt(issuedAt)
    .setExpirationTime(expiresAt)
    .setAudience("appstoreconnect-v1")
    .sign(key);

  jwtCache = {
    token,
    expiresAt: now + JWT_CACHE_TTL_MS,
  };
  return token;
}

function baseUrlFor(environment: AppleEnvironment): string {
  return environment === "sandbox" ? SANDBOX_BASE_URL : PROD_BASE_URL;
}

interface AppleApiRequestOptions {
  /** Override de ambiente para esta call (default = env var). */
  environment?: AppleEnvironment;
}

async function appleApiGet<T>(path: string, opts: AppleApiRequestOptions = {}): Promise<T> {
  const config = readConfig();
  const env = opts.environment ?? config.environment;
  const url = `${baseUrlFor(env)}${path}`;
  const jwt = await signAppleApiJwt();

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new IapApiRequestError(res.status, body);
  }

  return (await res.json()) as T;
}

/**
 * Detecta se o erro indica "transação não existe neste ambiente" — sinal
 * típico para retentar no ambiente oposto (Apple sandbox/prod cross-check).
 *
 * Apple retorna 404 com `errorCode` 4040010 (TransactionIdNotFoundError) ou
 * 4040005 (OriginalTransactionIdNotFoundError) nesses casos.
 */
function isTransactionNotFoundError(err: unknown): boolean {
  if (!(err instanceof IapApiRequestError) || err.status !== 404) return false;
  return err.body.includes("4040010") || err.body.includes("4040005");
}

// ============================================================
// Tipos parciais das respostas (cobre só o que consumimos)
// ============================================================

export interface SubscriptionStatusResponse {
  environment: "Sandbox" | "Production";
  bundleId: string;
  appAppleId?: number;
  data: Array<{
    subscriptionGroupIdentifier: string;
    lastTransactions: Array<{
      originalTransactionId: string;
      /** 1=active, 2=expired, 3=in billing retry, 4=in grace period, 5=revoked */
      status: 1 | 2 | 3 | 4 | 5;
      /** JWS-encoded JWSTransactionDecodedPayload */
      signedTransactionInfo: string;
      /** JWS-encoded JWSRenewalInfoDecodedPayload */
      signedRenewalInfo: string;
    }>;
  }>;
}

export interface TransactionInfoResponse {
  /** JWS-encoded JWSTransactionDecodedPayload */
  signedTransactionInfo: string;
}

// ============================================================
// API pública
// ============================================================

/**
 * GET /inApps/v1/subscriptions/{originalTransactionId}
 *
 * Auto-fallback: se o ambiente configurado retorna "transaction not found",
 * tenta o ambiente oposto uma única vez. Útil em prod para sandbox testers.
 */
export async function getSubscriptionStatuses(
  originalTransactionId: string
): Promise<SubscriptionStatusResponse> {
  const config = readConfig();
  const path = `/inApps/v1/subscriptions/${encodeURIComponent(originalTransactionId)}`;

  try {
    return await appleApiGet<SubscriptionStatusResponse>(path, { environment: config.environment });
  } catch (err) {
    if (isTransactionNotFoundError(err)) {
      const fallback: AppleEnvironment = config.environment === "production" ? "sandbox" : "production";
      return await appleApiGet<SubscriptionStatusResponse>(path, { environment: fallback });
    }
    throw err;
  }
}

/**
 * GET /inApps/v1/transactions/{transactionId}
 *
 * Mesmo fallback prod↔sandbox de `getSubscriptionStatuses`.
 */
export async function getTransactionInfo(transactionId: string): Promise<TransactionInfoResponse> {
  const config = readConfig();
  const path = `/inApps/v1/transactions/${encodeURIComponent(transactionId)}`;

  try {
    return await appleApiGet<TransactionInfoResponse>(path, { environment: config.environment });
  } catch (err) {
    if (isTransactionNotFoundError(err)) {
      const fallback: AppleEnvironment = config.environment === "production" ? "sandbox" : "production";
      return await appleApiGet<TransactionInfoResponse>(path, { environment: fallback });
    }
    throw err;
  }
}

/** Permite limpar o cache de JWT (test/recover quando rotacionar a key). */
export function clearAppleApiJwtCache(): void {
  jwtCache = null;
}

/** Indica se as envs necessárias estão setadas — útil para health checks. */
export function isAppleApiConfigured(): boolean {
  try {
    readConfig();
    return true;
  } catch {
    return false;
  }
}
