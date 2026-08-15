/**
 * O ÚNICO lugar que troca código por token e que renova token de wearable.
 *
 * Por que centralizar: o Whoop **rotaciona o refresh token a cada renovação**. Quem
 * persiste só o access token quebra a conexão em silêncio na renovação seguinte — o
 * usuário fica eternamente "conectado" sem receber dado nenhum. Com um ponto só,
 * essa regra é escrita uma vez e vale para toda marca que entrar depois.
 */

import { prisma } from "@/lib/db";
import { PROVIDERS, redirectUri, type WearableProvider } from "./types";

export interface TokenResponse {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: Date | null;
  scope: string | null;
  /** Polar devolve o id do usuário já na troca do código (`x_user_id`). */
  externalUserId: string | null;
}

interface RawTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  x_user_id?: number | string;
}

function parseToken(raw: RawTokenResponse): TokenResponse {
  return {
    accessToken: raw.access_token,
    refreshToken: raw.refresh_token ?? null,
    // Polar não expira; nesse caso `expiresAt` fica nulo e nada é renovado.
    expiresAt: raw.expires_in ? new Date(Date.now() + raw.expires_in * 1000) : null,
    scope: raw.scope ?? null,
    externalUserId: raw.x_user_id != null ? String(raw.x_user_id) : null,
  };
}

async function requestToken(
  provider: WearableProvider,
  body: Record<string, string>
): Promise<TokenResponse> {
  const config = PROVIDERS[provider];
  const clientId = config.clientId();
  const clientSecret = config.clientSecret();

  if (!clientId || !clientSecret) {
    throw new Error(`[wearables] ${provider}: credenciais ausentes no .env`);
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const params = new URLSearchParams(body);

  if (config.tokenAuth === "basic") {
    headers.Authorization = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`;
    headers.Accept = "application/json";
  } else {
    params.set("client_id", clientId);
    params.set("client_secret", clientSecret);
  }

  const res = await fetch(config.tokenUrl, { method: "POST", headers, body: params });
  const text = await res.text();

  if (!res.ok) {
    throw new TokenError(`[wearables] ${provider}: token endpoint ${res.status}: ${text}`, text);
  }

  return parseToken(JSON.parse(text) as RawTokenResponse);
}

export class TokenError extends Error {
  readonly payload: string;

  constructor(message: string, payload: string) {
    super(message);
    this.name = "TokenError";
    this.payload = payload;
  }

  /** Consentimento revogado/refresh queimado — reconectar é a única saída. */
  get isInvalidGrant(): boolean {
    return /invalid_grant|invalid_token|unauthorized/i.test(this.payload);
  }
}

/** Troca o `code` do callback pelos tokens iniciais. */
export function exchangeCode(provider: WearableProvider, code: string): Promise<TokenResponse> {
  return requestToken(provider, {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri(provider),
  });
}

/** URL de autorização. O `state` é o userId, igual ao Strava. */
export function authorizeUrl(provider: WearableProvider, state: string): string {
  const config = PROVIDERS[provider];
  const params = new URLSearchParams({
    client_id: config.clientId() ?? "",
    redirect_uri: redirectUri(provider),
    response_type: "code",
    scope: config.scope,
    state,
  });
  return `${config.authorizeUrl}?${params}`;
}

export interface AuthedClient {
  integrationId: string;
  accessToken: string;
  externalUserId: string;
  provider: WearableProvider;
  userId: string;
  webhookSecret: string | null;
}

/**
 * Devolve um cliente com access token válido, renovando se necessário.
 * `null` = não conectado, ou conexão que precisa de reautorização.
 */
export async function getAuthedWearableClient(
  userId: string,
  provider: WearableProvider
): Promise<AuthedClient | null> {
  const integration = await prisma.wearableIntegration.findUnique({
    where: { userId_provider: { userId, provider } },
  });

  if (!integration || integration.status !== "active") return null;

  const asClient = (accessToken: string): AuthedClient => ({
    integrationId: integration.id,
    accessToken,
    externalUserId: integration.externalUserId,
    provider,
    userId,
    webhookSecret: integration.webhookSecret,
  });

  const needsRefresh =
    integration.tokenExpiry != null &&
    integration.tokenExpiry.getTime() < Date.now() + 5 * 60 * 1000;

  if (!needsRefresh || !integration.refreshToken) return asClient(integration.accessToken);

  const body: Record<string, string> = {
    grant_type: "refresh_token",
    refresh_token: integration.refreshToken,
  };
  // O Whoop exige o scope `offline` também na renovação — sem ele, a resposta vem
  // sem refresh token novo e a conexão morre na renovação seguinte.
  if (provider === "whoop") body.scope = "offline";

  let refreshed: TokenResponse;
  try {
    refreshed = await requestToken(provider, body);
  } catch (error) {
    if (error instanceof TokenError && error.isInvalidGrant) {
      // NÃO apagar a integração (o Strava apaga): o usuário perderia o vínculo sem
      // entender por quê. `status` devolve connected: false e ele reconecta.
      await prisma.wearableIntegration.update({
        where: { id: integration.id },
        data: { status: "needs_reauth" },
      });
      console.warn(`[wearables] ${provider}: refresh recusado para ${userId}, needs_reauth`);
      return null;
    }
    console.error(`[wearables] ${provider}: falha ao renovar token de ${userId}:`, error);
    return null;
  }

  // Gravação condicional: se outra requisição renovou em paralelo, o refresh token
  // que lemos já não é o corrente e o UPDATE não afeta linha nenhuma. Nesse caso o
  // token válido é o que a outra gravou — releia em vez de sobrescrever.
  const { count } = await prisma.wearableIntegration.updateMany({
    where: { id: integration.id, refreshToken: integration.refreshToken },
    data: {
      accessToken: refreshed.accessToken,
      refreshToken: refreshed.refreshToken ?? integration.refreshToken,
      tokenExpiry: refreshed.expiresAt,
      status: "active",
    },
  });

  if (count === 0) {
    const current = await prisma.wearableIntegration.findUnique({
      where: { id: integration.id },
      select: { accessToken: true, status: true },
    });
    if (!current || current.status !== "active") return null;
    return asClient(current.accessToken);
  }

  return asClient(refreshed.accessToken);
}
