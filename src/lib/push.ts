import admin from "firebase-admin";
import { prisma } from "@/lib/db";
import { computeUserBadge } from "@/lib/app-badge";

// Lazy singleton — em dev sem FIREBASE_SERVICE_ACCOUNT_JSON setado, getAdminApp()
// devolve null e sendPushToUser vira no-op (não derruba o build local).
let cachedApp: admin.app.App | null | undefined;

function getAdminApp(): admin.app.App | null {
  if (cachedApp !== undefined) return cachedApp;

  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    console.warn("[push] FIREBASE_SERVICE_ACCOUNT_JSON ausente — push desativado");
    cachedApp = null;
    return null;
  }

  try {
    const credentials = JSON.parse(raw);
    cachedApp = admin.apps.length
      ? admin.app()
      : admin.initializeApp({ credential: admin.credential.cert(credentials) });
    return cachedApp;
  } catch (err) {
    console.error("[push] Falha ao inicializar firebase-admin:", err);
    cachedApp = null;
    return null;
  }
}

export interface PushPayload {
  title: string;
  body: string;
  data: Record<string, string>;
  /**
   * Badge do ícone do app. Quando omitido, `sendPushToUser` calcula sozinho via
   * `computeUserBadge` — assim TODO push que já sai hoje (lembrete, gamificação,
   * amizade, suporte, win-back) corrige o círculo de graça, sem tocar em nenhum
   * call site.
   */
  badge?: number;
}

/**
 * Cleanup automático: FCM marca tokens inválidos quando o app foi desinstalado
 * ou o token rotacionou. Sem isso, a base acumula tokens mortos infinitamente
 * e cada push gasta quota em destinos que nunca recebem.
 */
async function cleanupDeadTokens(
  userId: string,
  tokens: Array<{ deviceId: string }>,
  responses: admin.messaging.SendResponse[],
): Promise<void> {
  const deadDeviceIds: string[] = [];
  responses.forEach((r, i) => {
    if (r.success) return;
    const code = r.error?.code;
    if (
      code === "messaging/registration-token-not-registered" ||
      code === "messaging/invalid-argument" ||
      code === "messaging/invalid-registration-token"
    ) {
      deadDeviceIds.push(tokens[i].deviceId);
    }
  });

  if (deadDeviceIds.length > 0) {
    await prisma.deviceToken.deleteMany({
      where: { userId, deviceId: { in: deadDeviceIds } },
    });
  }
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  const app = getAdminApp();
  if (!app) return;

  const tokens = await prisma.deviceToken.findMany({
    where: { userId },
    select: { token: true, deviceId: true },
  });
  if (tokens.length === 0) return;

  // Push é mais importante que o círculo: se o cálculo falhar, envia sem badge.
  let badge = payload.badge;
  if (typeof badge !== "number") {
    badge = await computeUserBadge(userId).catch(() => undefined);
  }

  const message: admin.messaging.MulticastMessage = {
    tokens: tokens.map((t) => t.token),
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    apns: {
      payload: {
        aps: {
          sound: "default",
          ...(typeof badge === "number" ? { badge: Math.max(0, badge) } : {}),
        },
      },
    },
    android: { priority: "high" },
  };

  const res = await admin.messaging().sendEachForMulticast(message);
  await cleanupDeadTokens(userId, tokens, res.responses);
}

/**
 * Push badge-only: sem banner, sem som, sem acordar o app. O SO só troca o número
 * do ícone. É o que fecha o gap de o badge ficar congelado enquanto o app não é
 * aberto — só o APNs consegue escrever o círculo com o app encerrado.
 */
export async function sendBadgeOnly(userId: string, badge: number): Promise<void> {
  const app = getAdminApp();
  if (!app) return;

  const tokens = await prisma.deviceToken.findMany({
    where: { userId, platform: "ios" }, // Android não tem badge de launcher padronizado
    select: { token: true, deviceId: true },
  });
  if (tokens.length === 0) return;

  const res = await admin.messaging().sendEachForMulticast({
    tokens: tokens.map((t) => t.token),
    data: { kind: "badge" },
    apns: {
      headers: {
        // A Apple exige apns-push-type desde iOS 13. Badge conta como "alert"
        // (afeta a UI), NÃO como "background" — pushes background são proibidos
        // de carregar badge/alert/sound e seriam descartados em silêncio.
        "apns-push-type": "alert",
        // Prioridade 5: não há urgência em atualizar um círculo. Deixa o SO
        // agrupar a entrega e poupar bateria.
        "apns-priority": "5",
      },
      // `aps` sem `alert` e sem `sound` = nada aparece na tela, só o badge muda.
      // NÃO incluir `notification` na mensagem: o FCM montaria um `aps.alert` a
      // partir dele e o usuário levaria um banner vazio.
      payload: { aps: { badge: Math.max(0, badge) } },
    },
  });

  await cleanupDeadTokens(userId, tokens, res.responses);
}

/**
 * Fire-and-forget: recalcula e empurra o badge sem entrar no caminho da resposta
 * HTTP. Usado nas rotas que mudam pendência (toggle de hábito, tarefas, check-out)
 * para o círculo apagar na hora quando a ação veio do navegador, em vez de esperar
 * a próxima rodada do cron.
 */
export function refreshAppBadge(userId: string): void {
  void (async () => {
    const settings = await prisma.settings.findUnique({
      where: { userId },
      select: { pushEnabled: true },
    });
    if (settings && settings.pushEnabled === false) return;
    await sendBadgeOnly(userId, await computeUserBadge(userId));
  })().catch(() => {});
}
