import admin from "firebase-admin";
import { prisma } from "@/lib/db";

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
}

export async function sendPushToUser(userId: string, payload: PushPayload): Promise<void> {
  const app = getAdminApp();
  if (!app) return;

  const tokens = await prisma.deviceToken.findMany({
    where: { userId },
    select: { token: true, deviceId: true },
  });
  if (tokens.length === 0) return;

  const message: admin.messaging.MulticastMessage = {
    tokens: tokens.map((t) => t.token),
    notification: { title: payload.title, body: payload.body },
    data: payload.data,
    apns: { payload: { aps: { sound: "default" } } },
    android: { priority: "high" },
  };

  const res = await admin.messaging().sendEachForMulticast(message);

  // Cleanup automático: FCM marca tokens inválidos quando o app foi desinstalado
  // ou o token rotacionou. Sem isso, a base acumula tokens mortos infinitamente
  // e cada push gasta quota em destinos que nunca recebem.
  const deadDeviceIds: string[] = [];
  res.responses.forEach((r, i) => {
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
