/**
 * Contrato comum das integrações de wearable.
 *
 * O JSON das rotas espelha exatamente o que o Strava já devolve — é o formato que o
 * cliente Flutter em produção sabe consumir (`strava_service.dart`,
 * `strava_connect_card.dart` viram cópia quase 1:1). Campo que a fonte não tem sai
 * como `null`; NUNCA some do JSON, senão cada marca vira uma tela nova no app.
 */

export type WearableProvider = "whoop" | "polar";

export const WEARABLE_PROVIDERS: WearableProvider[] = ["whoop", "polar"];

/** Idêntico a `StravaStatus` (src/types/training.ts). */
export interface WearableStatus {
  connected: boolean;
  athleteName: string | null;
  profileImageUrl: string | null;
  lastSyncAt: string | null;
  /**
   * Há credencial da marca no ambiente. Enquanto não houver, o card não aparece:
   * botão de conectar que leva a uma URL de autorização sem client_id é pior do que
   * card nenhum. Campo extra, ignorado por quem não conhece — não quebra o contrato.
   */
  configured: boolean;
}

/** Treino vindo de wearable, já normalizado, pronto para virar `CardioSession`. */
export interface ExternalWorkout {
  externalId: string;
  source: WearableProvider;
  activityType: string; // "run" | "walk" | "bike" | "swim" | "hike" | "other"
  /** Dia local do usuário ("YYYY-MM-DD"), derivado do offset do próprio payload. */
  date: string;
  startedAt: Date;
  finishedAt: Date;
  durationSec: number;
  distanceMeters: number | null;
  avgHeartRate: number | null;
  maxHeartRate: number | null;
  caloriesBurned: number | null;
  title: string | null;
}

export interface ProviderConfig {
  id: WearableProvider;
  label: string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  /** Autenticação do endpoint de token: Basic (Polar) ou credenciais no body (Whoop). */
  tokenAuth: "basic" | "body";
  clientId: () => string | undefined;
  clientSecret: () => string | undefined;
}

export const PROVIDERS: Record<WearableProvider, ProviderConfig> = {
  whoop: {
    id: "whoop",
    label: "Whoop",
    authorizeUrl: "https://api.prod.whoop.com/oauth/oauth2/auth",
    tokenUrl: "https://api.prod.whoop.com/oauth/oauth2/token",
    // `offline` é obrigatório: sem ele não vem refresh token e a conexão morre em
    // uma hora, com o usuário achando que continua conectado.
    scope: "offline read:profile read:recovery read:sleep read:cycles read:workout",
    tokenAuth: "body",
    clientId: () => process.env.WHOOP_CLIENT_ID,
    clientSecret: () => process.env.WHOOP_CLIENT_SECRET,
  },
  polar: {
    id: "polar",
    label: "Polar",
    authorizeUrl: "https://flow.polar.com/oauth2/authorization",
    tokenUrl: "https://polarremote.com/v2/oauth2/token",
    scope: "accesslink.read_all",
    tokenAuth: "basic",
    clientId: () => process.env.POLAR_CLIENT_ID,
    clientSecret: () => process.env.POLAR_CLIENT_SECRET,
  },
};

export function isWearableProvider(value: string): value is WearableProvider {
  return value === "whoop" || value === "polar";
}

/** URL de callback — página web, como no Strava (o app não declara URL scheme). */
export function redirectUri(provider: WearableProvider): string {
  return `${process.env.NEXTAUTH_URL}/api/${provider}/callback`;
}

/** Para onde o usuário volta depois do OAuth, com o mesmo padrão de query do Strava. */
export function callbackRedirect(provider: WearableProvider, outcome: string, reason?: string): string {
  const suffix = reason ? `&reason=${encodeURIComponent(reason)}` : "";
  return `/training?tab=cardio&${provider}=${outcome}${suffix}`;
}
