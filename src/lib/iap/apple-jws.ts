/**
 * Apple JWS verifier — wrapper sobre `@apple/app-store-server-library`.
 *
 * Substitui a verificação manual da Fase 1 (que só conferia fingerprint do root)
 * pela validação completa de chain x509 + OCSP da lib oficial Apple. A API
 * pública (`verifyAppleJWS<T>`, `decodeAppleJwsHeader`, `UntrustedAppleJwsError`,
 * `MalformedAppleJwsError`) permanece a mesma — callers da Fase 1 não percebem
 * a troca.
 *
 * Trust roots: lemos os 4 certificados raiz da Apple de
 * `src/lib/iap/apple-roots/*.cer` (DER). Os arquivos foram baixados de
 * https://www.apple.com/certificateauthority/ e https://www.apple.com/appleca/
 * e são bundle de build (sem fetch em runtime).
 *
 * Estratégia de ambiente: instanciamos um `SignedDataVerifier` para production
 * e outro para sandbox. O caller escolhe; helpers tipados tentam production
 * primeiro e caem para sandbox em caso de mismatch.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import {
  SignedDataVerifier,
  Environment,
  VerificationException,
  VerificationStatus,
  type ResponseBodyV2DecodedPayload as LibNotificationPayload,
  type JWSTransactionDecodedPayload as LibTransactionPayload,
  type JWSRenewalInfoDecodedPayload as LibRenewalInfoPayload,
} from "@apple/app-store-server-library";
import { decodeProtectedHeader } from "jose";
import { IAP_BUNDLE_ID } from "./products";
import type {
  JWSDecodedHeader,
  JWSTransactionDecodedPayload,
  JWSRenewalInfoDecodedPayload,
  ResponseBodyV2DecodedPayload,
} from "./notification-types";

// App Apple ID = numérico do app na App Store. Lumeon = 6764142153.
const APP_APPLE_ID = 6764142153;
const APPLE_BUNDLE_ID = process.env.APPLE_IAP_BUNDLE_ID || IAP_BUNDLE_ID;

// OCSP / CRL online checks. Default `true` (strict). Pode ser desligado em
// ambientes de teste internos via env (não exponha em prod).
const ENABLE_ONLINE_CHECKS = process.env.APPLE_IAP_DISABLE_ONLINE_CHECKS !== "true";

// =====================================================================
// Erros — re-empacotam exceptions da lib pra manter a API da Fase 1.
// =====================================================================

export class UntrustedAppleJwsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UntrustedAppleJwsError";
  }
}

export class MalformedAppleJwsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MalformedAppleJwsError";
  }
}

// =====================================================================
// Trust roots — carregados uma única vez no boot do processo.
// =====================================================================

let cachedRoots: Buffer[] | null = null;

function loadAppleRootCertificates(): Buffer[] {
  if (cachedRoots) return cachedRoots;
  const dir = path.join(process.cwd(), "src/lib/iap/apple-roots");
  const files = [
    "AppleIncRootCertificate.cer",
    "AppleComputerRootCertificate.cer",
    "AppleRootCA-G2.cer",
    "AppleRootCA-G3.cer",
  ];
  const buffers: Buffer[] = [];
  for (const name of files) {
    try {
      buffers.push(readFileSync(path.join(dir, name)));
    } catch (err) {
      // Em ambientes onde o cwd é diferente do repo (ex: workers em
      // subprocess), permita override via env var.
      const override = process.env.APPLE_IAP_ROOTS_DIR;
      if (override) {
        try {
          buffers.push(readFileSync(path.join(override, name)));
          continue;
        } catch {
          /* fallthrough */
        }
      }
      throw new Error(
        `[iap-jws] Apple root cert not found: ${name}. ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }
  cachedRoots = buffers;
  return buffers;
}

// =====================================================================
// SignedDataVerifier — instâncias prod/sandbox lazy.
// =====================================================================

let prodVerifier: SignedDataVerifier | null = null;
let sandboxVerifier: SignedDataVerifier | null = null;

function getVerifier(environment: Environment): SignedDataVerifier {
  if (environment === Environment.PRODUCTION) {
    if (!prodVerifier) {
      prodVerifier = new SignedDataVerifier(
        loadAppleRootCertificates(),
        ENABLE_ONLINE_CHECKS,
        Environment.PRODUCTION,
        APPLE_BUNDLE_ID,
        APP_APPLE_ID
      );
    }
    return prodVerifier;
  }
  if (!sandboxVerifier) {
    sandboxVerifier = new SignedDataVerifier(
      loadAppleRootCertificates(),
      ENABLE_ONLINE_CHECKS,
      Environment.SANDBOX,
      APPLE_BUNDLE_ID,
      APP_APPLE_ID
    );
  }
  return sandboxVerifier;
}

// =====================================================================
// Helpers tipados — preferidos para uso novo (Fase 2 endpoints).
// =====================================================================

/** Verifica e decodifica um signedPayload de App Store Server Notification V2. */
export async function verifyAppleNotification(
  signedPayload: string
): Promise<ResponseBodyV2DecodedPayload> {
  return runWithEnvFallback<LibNotificationPayload>((v) =>
    v.verifyAndDecodeNotification(signedPayload)
  ) as Promise<ResponseBodyV2DecodedPayload>;
}

/** Verifica e decodifica `signedTransactionInfo` (transaction JWS). */
export async function verifyAppleTransaction(
  signedTransactionInfo: string
): Promise<JWSTransactionDecodedPayload> {
  return runWithEnvFallback<LibTransactionPayload>((v) =>
    v.verifyAndDecodeTransaction(signedTransactionInfo)
  ) as Promise<JWSTransactionDecodedPayload>;
}

/** Verifica e decodifica `signedRenewalInfo`. */
export async function verifyAppleRenewalInfo(
  signedRenewalInfo: string
): Promise<JWSRenewalInfoDecodedPayload> {
  return runWithEnvFallback<LibRenewalInfoPayload>((v) =>
    v.verifyAndDecodeRenewalInfo(signedRenewalInfo)
  ) as Promise<JWSRenewalInfoDecodedPayload>;
}

// =====================================================================
// API pública compatível com Fase 1.
// =====================================================================

/**
 * Decodifica o header JWS sem verificar assinatura — útil para roteamento
 * (qual `kid`/`x5c` está sendo usado). NUNCA confie em campos retornados
 * sem chamar `verifyAppleJWS` antes.
 */
export function decodeAppleJwsHeader(jws: string): JWSDecodedHeader {
  return decodeProtectedHeader(jws) as JWSDecodedHeader;
}

/**
 * Verifica um JWS Apple e devolve o payload decodificado.
 *
 * O wrapper roteia automaticamente para o método tipado correto da lib oficial
 * baseado no shape do payload (peeking sem confiar — o resultado só é
 * retornado se a lib aceitar a assinatura).
 *
 * Para callers novos da Fase 2, prefira os helpers tipados (`verifyAppleNotification`,
 * `verifyAppleTransaction`, `verifyAppleRenewalInfo`) que são mais explícitos.
 */
export async function verifyAppleJWS<T>(jws: string): Promise<T> {
  if (typeof jws !== "string" || !jws.includes(".")) {
    throw new MalformedAppleJwsError("JWS must be a compact-serialized string");
  }

  // Peek do payload (sem confiar) só para escolher o método correto da lib.
  // A lib faz a verificação criptográfica completa e rejeita payloads que
  // não casarem com o schema esperado.
  let peeked: Record<string, unknown>;
  try {
    const parts = jws.split(".");
    if (parts.length !== 3) {
      throw new Error("expected 3 segments");
    }
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    peeked = JSON.parse(json) as Record<string, unknown>;
  } catch (err) {
    throw new MalformedAppleJwsError(
      `Failed to peek JWS payload: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  let result: unknown;
  if (typeof peeked.notificationUUID === "string") {
    result = await verifyAppleNotification(jws);
  } else if (
    typeof peeked.transactionId === "string" &&
    typeof peeked.productId === "string"
  ) {
    result = await verifyAppleTransaction(jws);
  } else if (typeof peeked.autoRenewProductId === "string") {
    result = await verifyAppleRenewalInfo(jws);
  } else {
    throw new MalformedAppleJwsError("Unknown Apple JWS payload shape");
  }
  return result as T;
}

// =====================================================================
// Internals.
// =====================================================================

/**
 * Tenta verificar com instância production; em caso de erro de ambiente
 * (Apple "InvalidEnvironment" / mismatch), retenta com sandbox. Re-empacota
 * exceptions da lib pras classes do Lumeon.
 */
async function runWithEnvFallback<R>(
  exec: (verifier: SignedDataVerifier) => Promise<R>
): Promise<R> {
  try {
    return await exec(getVerifier(Environment.PRODUCTION));
  } catch (errProd) {
    if (isEnvironmentMismatch(errProd)) {
      try {
        return await exec(getVerifier(Environment.SANDBOX));
      } catch (errSandbox) {
        throw remapVerificationError(errSandbox);
      }
    }
    throw remapVerificationError(errProd);
  }
}

function isEnvironmentMismatch(err: unknown): boolean {
  if (!(err instanceof VerificationException)) return false;
  // VerificationException é construída com `super()` (sem mensagem) — o status
  // real fica em `err.status` como enum numérico.
  return err.status === VerificationStatus.INVALID_ENVIRONMENT;
}

function remapVerificationError(err: unknown): Error {
  if (err instanceof VerificationException) {
    const status = err.status;
    const label = VerificationStatus[status] ?? `status=${status}`;
    const causeMsg =
      err.cause instanceof Error ? `: ${err.cause.message}` : "";
    if (
      status === VerificationStatus.INVALID_APP_IDENTIFIER ||
      status === VerificationStatus.INVALID_ENVIRONMENT
    ) {
      return new MalformedAppleJwsError(`${label}${causeMsg}`);
    }
    return new UntrustedAppleJwsError(`${label}${causeMsg}`);
  }
  if (err instanceof Error) return err;
  return new Error(String(err));
}
