import makeWASocket, {
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
  generateWAMessage,
  generateMessageIDV2,
  WASocket,
  proto,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import QRCode from "qrcode";
// Use @cacheable/node-cache — same package Baileys uses internally
import { NodeCache } from "@cacheable/node-cache";
import pino from "pino";
import path from "path";
import fs from "fs";
import { incrementCounter, recordLatency } from "@/lib/metrics";
import {
  tryAcquireLeadership,
  releaseLeadership,
  isWhatsAppLeader,
} from "@/lib/whatsapp-leader";

// Logger for Baileys internals — warn level to see important messages
const baileysLogger = pino({ level: "warn" });

// Retry counter cache — tracks message retry counts for re-encryption
// Must be outside makeWASocket so it persists across reconnects
const msgRetryCounterCache = new NodeCache({ stdTTL: 3600, useClones: false });

// Reconnection limiter — prevents infinite reconnect loops that crash the process
const RECONNECT_MAX = 10;
const RECONNECT_WINDOW_MS = 60_000; // 1 minute
let reconnectAttempts = 0;
let reconnectWindowStart = Date.now();

// Motivos de desconexão em que reconectar é PIOR que ficar fora do ar:
//   403 forbidden           → número bloqueado/banido ou device revogado
//   411 multideviceMismatch → pareamento inválido; só QR novo resolve
//   440 connectionReplaced  → outra instância assumiu a sessão (ping-pong)
const FATAL_DISCONNECT_REASONS = new Set<number>([
  DisconnectReason.forbidden,
  DisconnectReason.multideviceMismatch,
  DisconnectReason.connectionReplaced,
]);

// User devices cache — moderate TTL to balance freshness vs rate-limiting
// Too short (10s) causes excessive device list refetches → WhatsApp may rate-limit
// Too long (300s default) can serve stale device lists
const userDevicesCache = new NodeCache({ stdTTL: 120, useClones: false });

const SESSION_PATH = path.join(process.cwd(), "whatsapp-session");
const LID_MAP_PATH = path.join(SESSION_PATH, "lid-map.json");

// ── Política de envio (anti-ban) ─────────────────────────────────────────────
//
// POR QUE ISSO EXISTE: o número foi banido em 5/jul e 24/jul/2026. O gatilho não
// é volume (~100 msgs/dia no pico) — é o PADRÃO: em 60 dias, 51 destinatários
// receberam notificação e 47 (92%) nunca responderam, com pico de 39,6 msgs/dia
// numa única pessoa. Conversa unidirecional em massa, por cliente não-oficial,
// é exatamente o que o classificador do WhatsApp trata como spam. Número
// reincidente entra com reputação negativa e volta a cair em horas.
//
// A mitigação é deixar de ser EMISSOR e virar RESPONSOR: o número só fala
// dentro de conversas que o usuário iniciou.
//
//   all          — libera tudo (comportamento histórico)
//   replies-only — só respostas ao usuário + operacional pontual (DEFAULT)
//   off          — silêncio total no WhatsApp
//
// O default é o modo restrito de propósito: se a env não propagar para um slot
// do blue/green, o comportamento seguro é o que prevalece. Para voltar ao envio
// proativo, defina WHATSAPP_OUTBOUND_MODE=all.
export type OutboundMode = "all" | "replies-only" | "off";

/**
 * - `reply`       resposta a uma mensagem que o usuário mandou (bot de comandos)
 * - `operational` disparo pontual pedido pelo próprio usuário (código de
 *                 verificação, resposta de ticket) ou alerta interno ao admin
 * - `proactive`   lembrete/notificação/broadcast que o usuário não pediu agora
 */
export type OutboundKind = "reply" | "operational" | "proactive";

export function getOutboundMode(): OutboundMode {
  const raw = (process.env.WHATSAPP_OUTBOUND_MODE || "").trim().toLowerCase();
  if (raw === "all" || raw === "off") return raw;
  return "replies-only";
}

/** Erro tipado — deixa o call site distinguir política de falha real de envio. */
export class WhatsAppOutboundBlockedError extends Error {
  readonly kind: OutboundKind;
  readonly mode: OutboundMode;
  constructor(kind: OutboundKind, mode: OutboundMode) {
    super(`WhatsApp outbound bloqueado (kind=${kind}, mode=${mode})`);
    this.name = "WhatsAppOutboundBlockedError";
    this.kind = kind;
    this.mode = mode;
  }
}

export function isOutboundAllowed(kind: OutboundKind): boolean {
  const mode = getOutboundMode();
  if (mode === "off") return false;
  if (mode === "all") return true;
  return kind !== "proactive"; // replies-only
}

/** Atalho de leitura para quem só quer saber se pode disparar proativo. */
export function isProactiveOutboundAllowed(): boolean {
  return isOutboundAllowed("proactive");
}

// Use globalThis to share state across all module instances (Turbopack/Next.js)
interface WhatsAppGlobal {
  sock: WASocket | null;
  connectionState: "disconnected" | "connecting" | "open";
  latestQR: string | null;
  connectedNumber: string | null;
  connectedName: string | null;
  autoReconnect: boolean;
  lidToJid: Map<string, string>;
  messageHandler: ((msg: proto.IWebMessageInfo, jid: string) => void) | null;
}

const g = globalThis as typeof globalThis & {
  __whatsapp?: WhatsAppGlobal;
  __waMessageStore?: Map<string, proto.IMessage>;
};
if (!g.__whatsapp) {
  g.__whatsapp = {
    sock: null,
    connectionState: "disconnected",
    latestQR: null,
    connectedNumber: null,
    connectedName: null,
    autoReconnect: true,
    lidToJid: new Map(),
    messageHandler: null,
  };
}
// Store sent messages for retry handler (max 1000, auto-cleanup)
if (!g.__waMessageStore) {
  g.__waMessageStore = new Map();
}
const wa = g.__whatsapp;
const messageStore = g.__waMessageStore;

/** Store a sent message so Baileys can re-send it when recipient requests retry */
function storeMessage(msgId: string, message: proto.IMessage) {
  messageStore.set(msgId, message);
  // Cleanup old entries if store gets too large
  if (messageStore.size > 1000) {
    const keys = Array.from(messageStore.keys());
    for (let i = 0; i < 200; i++) messageStore.delete(keys[i]);
  }
}

// Load LID map from disk on init
function loadLidMap() {
  try {
    if (fs.existsSync(LID_MAP_PATH)) {
      const obj = JSON.parse(fs.readFileSync(LID_MAP_PATH, "utf-8"));
      for (const [k, v] of Object.entries(obj)) wa.lidToJid.set(k, v as string);
      console.log(`[whatsapp] Loaded LID map: ${wa.lidToJid.size} entries`);
    }
  } catch {}
}

function saveLidMap() {
  try {
    fs.mkdirSync(SESSION_PATH, { recursive: true });
    const obj: Record<string, string> = {};
    for (const [k, v] of wa.lidToJid) obj[k] = v;
    fs.writeFileSync(LID_MAP_PATH, JSON.stringify(obj));
  } catch {}
}

// Resolve LID to phone JID
function resolveJid(jid: string): string {
  if (jid.endsWith("@s.whatsapp.net")) return jid;
  if (jid.endsWith("@lid")) {
    const resolved = wa.lidToJid.get(jid);
    if (resolved) return resolved;
  }
  return jid;
}

export function getConnectionState() {
  return wa.connectionState;
}

export function getLatestQR() {
  return wa.latestQR;
}

export function getConnectedInfo() {
  return { number: wa.connectedNumber, name: wa.connectedName };
}

export function setMessageHandler(handler: (msg: proto.IWebMessageInfo, jid: string) => void) {
  wa.messageHandler = handler;
}

function clearSession() {
  try {
    if (fs.existsSync(SESSION_PATH)) {
      fs.rmSync(SESSION_PATH, { recursive: true, force: true });
      console.log("[whatsapp] Session cleared.");
    }
  } catch (err) {
    console.error("[whatsapp] Failed to clear session:", err);
  }
  // Sessão nova = warm-up recomeça do zero
  warmupStartedAtCache = null;
}

export async function disconnectWhatsApp() {
  wa.autoReconnect = false;
  if (wa.sock) {
    try {
      wa.sock.end(undefined);
    } catch {}
    wa.sock = null;
  }
  wa.connectionState = "disconnected";
  wa.connectedNumber = null;
  wa.connectedName = null;
  wa.latestQR = null;
  clearSession();
  // Libera a trava para que outro processo possa assumir imediatamente.
  releaseLeadership();
}

// Follower: enquanto outro processo for o líder, tentamos assumir de tempos em
// tempos. Cobre o caso do líder morrer (deploy/crash) sem ninguém reconectar.
const LEADERSHIP_RETRY_MS = 30_000;
let leadershipRetryTimer: ReturnType<typeof setInterval> | null = null;

function hasSavedSession(): boolean {
  try {
    return fs.existsSync(path.join(SESSION_PATH, "creds.json"));
  } catch {
    return false;
  }
}

function scheduleLeadershipRetry(): void {
  if (leadershipRetryTimer) return;
  leadershipRetryTimer = setInterval(() => {
    // Já conectado, desligado de propósito, ou sem sessão: nada a fazer.
    if (wa.sock || isWhatsAppLeader() || !wa.autoReconnect || !hasSavedSession()) return;
    if (!tryAcquireLeadership()) return;

    clearInterval(leadershipRetryTimer!);
    leadershipRetryTimer = null;
    console.log("[whatsapp] Líder anterior sumiu — assumindo a conexão.");
    // A trava já é nossa; connectWhatsApp revalida sem risco de corrida.
    connectWhatsApp().catch((err) =>
      console.error("[whatsapp] Takeover falhou:", err)
    );
  }, LEADERSHIP_RETRY_MS);
  if (typeof leadershipRetryTimer.unref === "function") leadershipRetryTimer.unref();
}

/**
 * Conecta o WhatsApp neste processo — se e somente se este processo conseguir a
 * liderança. Retorna `null` quando outra instância já detém a conexão (ativo vs
 * standby do blue/green), caso em que agendamos uma tentativa de takeover.
 */
export async function connectWhatsApp(force = false): Promise<WASocket | null> {
  // Trava de instância única. Sem ela, ATIVO e STANDBY conectam o MESMO número
  // e ficam se derrubando (`connectionReplaced`/440) — padrão que o WhatsApp lê
  // como cliente anômalo, além de duplicar as respostas do bot.
  if (!tryAcquireLeadership()) {
    console.log(
      "[whatsapp] Outro processo detém a conexão (leader lock). Este fica como follower."
    );
    scheduleLeadershipRetry();
    return null;
  }

  // If force, clean up everything first
  if (force) {
    wa.autoReconnect = false;
    if (wa.sock) {
      try { wa.sock.end(undefined); } catch {}
      wa.sock = null;
    }
    wa.connectionState = "disconnected";
    wa.connectedNumber = null;
    wa.connectedName = null;
    wa.latestQR = null;
    clearSession();
    await new Promise((r) => setTimeout(r, 500));
  }

  if (wa.sock && wa.connectionState === "open") return wa.sock;
  if (wa.connectionState === "connecting" && wa.sock) return wa.sock;

  wa.autoReconnect = true;

  // Load LID map
  loadLidMap();

  const { state, saveCreds } = await useMultiFileAuthState(SESSION_PATH);
  const { version } = await fetchLatestBaileysVersion();

  wa.connectionState = "connecting";
  wa.latestQR = null;

  wa.sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      // Wrap keys with in-memory cache — prevents stale key reads from disk
      keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
    },
    logger: baileysLogger,
    printQRInTerminal: false,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    fireInitQueries: true,
    generateHighQualityLinkPreview: false,
    // Track retry counts — essential for re-encryption on retry requests
    msgRetryCounterCache,
    // Short-lived user devices cache — avoids stale device lists
    userDevicesCache,
    // CRITICAL: getMessage enables retry handling.
    // When a recipient can't decrypt, they request a retry.
    // Baileys needs the original message to re-encrypt and re-send.
    getMessage: async (key) => {
      const msg = messageStore.get(key.id || "");
      if (msg) {
        console.log(`[whatsapp] ✓ getMessage: found msg ${key.id} in store, re-sending`);
        return msg;
      }
      console.log(`[whatsapp] ✗ getMessage: msg ${key.id} NOT in store, returning empty`);
      return { conversation: "" };
    },
  });

  const currentSock = wa.sock;

  wa.sock.ev.on("creds.update", saveCreds);

  // Contacts — build LID→JID map
  wa.sock.ev.on("contacts.upsert", (contacts) => {
    for (const c of contacts) {
      const lid = (c as Record<string, unknown>).lid as string | undefined;
      if (lid && c.id.endsWith("@s.whatsapp.net")) {
        wa.lidToJid.set(lid, c.id);
      }
    }
    if (wa.lidToJid.size > 0) saveLidMap();
  });

  wa.sock.ev.on("contacts.update", (updates) => {
    for (const u of updates) {
      if (!u.id) continue;
      const lid = (u as Record<string, unknown>).lid as string | undefined;
      if (lid && u.id.endsWith("@s.whatsapp.net")) {
        wa.lidToJid.set(lid, u.id);
      }
    }
    if (wa.lidToJid.size > 0) saveLidMap();
  });

  // Real-time messages
  wa.sock.ev.on("messages.upsert", async ({ messages: msgs, type }) => {
    if (type !== "notify") return; // Only process real-time notifications
    for (const msg of msgs) {
      if (!msg.key?.remoteJid) continue;
      if (msg.key.fromMe) continue; // Ignore our own messages
      if (msg.key.remoteJid.endsWith("@g.us")) continue; // Ignore groups
      if (msg.key.remoteJid === "status@broadcast") continue; // Ignore status

      // Resolve JID — use senderPn (Baileys v6 provides this for LID messages)
      const keyAny = msg.key as Record<string, unknown>;
      const senderPn = keyAny.senderPn as string | undefined;
      let resolvedJid = resolveJid(msg.key.remoteJid);

      // If still a LID, try senderPn
      if (resolvedJid.endsWith("@lid") && senderPn && senderPn.endsWith("@s.whatsapp.net")) {
        resolvedJid = senderPn;
        wa.lidToJid.set(msg.key.remoteJid, senderPn);
        saveLidMap();
        console.log(`[whatsapp] LID resolved via senderPn: ${msg.key.remoteJid} → ${senderPn}`);
      }

      // Also try participant field
      if (resolvedJid.endsWith("@lid")) {
        const participant = keyAny.participant as string | undefined;
        if (participant && participant.endsWith("@s.whatsapp.net")) {
          resolvedJid = participant;
          wa.lidToJid.set(msg.key.remoteJid, participant);
          saveLidMap();
        }
      }

      // Log incoming message
      const text = msg.message?.conversation || msg.message?.extendedTextMessage?.text;
      const isAudio = !!msg.message?.audioMessage;
      console.log(`[whatsapp] MSG from ${resolvedJid}: ${text ? `"${text}"` : isAudio ? "[audio]" : "[no-text]"}`);

      if (wa.messageHandler) {
        try {
          wa.messageHandler(msg, resolvedJid);
        } catch (err) {
          console.error("[whatsapp] Message handler error:", err);
        }
      }
    }
  });

  wa.sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      try {
        wa.latestQR = await QRCode.toDataURL(qr, { width: 400, margin: 2 });
        console.log("[whatsapp] QR code generated.");
      } catch {
        wa.latestQR = null;
      }
    }

    if (connection === "close") {
      wa.connectionState = "disconnected";
      wa.connectedNumber = null;
      wa.connectedName = null;
      wa.latestQR = null;
      const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;

      incrementCounter("whatsapp_disconnects_total");
      // Alert admin about disconnect
      import("@/lib/alerts").then(({ checkAndAlertWhatsAppStatus }) => {
        checkAndAlertWhatsAppStatus("disconnected").catch(() => {});
      }).catch(() => {});

      if (reason === DisconnectReason.loggedOut) {
        console.log("[whatsapp] Logged out. Clearing session.");
        wa.sock = null;
        clearSession();
      } else if (FATAL_DISCONNECT_REASONS.has(reason as number)) {
        // 403/411/440 não são queda transitória — reconectar aqui é martelar.
        // Em 24/jul/2026 um 403 virou loop infinito de reconexão (conecta-corta),
        // que é justamente o tipo de insistência que consolida um ban; e em 440
        // quem "roubou" a sessão foi OUTRA instância nossa, então reconectar só
        // cria ping-pong entre os slots do blue/green.
        //
        // A sessão é PRESERVADA de propósito (não chamamos clearSession): serve
        // de diagnóstico e permite religar sem novo QR se o bloqueio for temporário.
        wa.autoReconnect = false;
        wa.sock = null;
        releaseLeadership();
        console.error(
          `[whatsapp] Desconectado com motivo FATAL (${reason}). Auto-reconnect DESLIGADO — ` +
            `sessão preservada. Verifique se o número foi bloqueado antes de religar.`
        );
        import("@/lib/alerts")
          .then(({ checkAndAlertWhatsAppStatus }) =>
            checkAndAlertWhatsAppStatus("disconnected").catch(() => {})
          )
          .catch(() => {});
      } else if (wa.autoReconnect && currentSock === wa.sock) {
        // Reset counter if outside the window
        const now = Date.now();
        if (now - reconnectWindowStart > RECONNECT_WINDOW_MS) {
          reconnectAttempts = 0;
          reconnectWindowStart = now;
        }
        reconnectAttempts++;

        if (reconnectAttempts > RECONNECT_MAX) {
          console.error(`[whatsapp] Too many reconnects (${RECONNECT_MAX} in ${RECONNECT_WINDOW_MS / 1000}s). Stopping auto-reconnect to prevent crash.`);
          wa.autoReconnect = false;
          wa.sock = null;
          releaseLeadership();
          import("@/lib/alerts").then(({ checkAndAlertWhatsAppStatus }) => {
            checkAndAlertWhatsAppStatus("disconnected").catch(() => {});
          }).catch(() => {});
        } else {
          const delay = Math.min(5000 * reconnectAttempts, 30000); // backoff: 5s, 10s, 15s... max 30s
          console.log(`[whatsapp] Disconnected (reason: ${reason}). Reconnecting in ${delay / 1000}s... (attempt ${reconnectAttempts}/${RECONNECT_MAX})`);
          wa.sock = null;
          setTimeout(() => {
            if (wa.autoReconnect) connectWhatsApp();
          }, delay);
        }
      } else {
        console.log(`[whatsapp] Disconnected (reason: ${reason}). Not reconnecting.`);
        wa.sock = null;
      }
    } else if (connection === "connecting") {
      wa.connectionState = "connecting";
    } else if (connection === "open") {
      wa.connectionState = "open";
      wa.latestQR = null;
      const me = wa.sock?.user;
      wa.connectedNumber = me?.id?.split(":")[0] || null;
      wa.connectedName = me?.name || null;
      console.log(`[whatsapp] Connected! Number: ${wa.connectedNumber}`);

      // Estampa o início do warm-up já na conexão (não espera o 1º envio), pra
      // que a supressão de categorias de rotina do dia 1 valha desde o minuto zero.
      getWarmupStartedAt();

      // Auto-dispara o aviso de recuperação (uma vez, logo após reconectar).
      // Enquanto ele roda, o notification-engine segura os lembretes do WhatsApp
      // — o aviso é sempre a 1ª mensagem que cada usuário recebe. Dynamic import
      // pra evitar ciclo de imports com wa-service-broadcast.
      //
      // ⚠️ Só roda com envio proativo liberado. Este auto-start é justamente o
      // que transformava CADA reconexão num disparo em massa para dezenas de
      // números — reconectar virava, sozinho, o gatilho do próximo ban.
      if (isProactiveOutboundAllowed()) {
        import("@/lib/wa-service-broadcast")
          .then(({ maybeAutoStartRecoveryBroadcast }) => maybeAutoStartRecoveryBroadcast())
          .catch((err) => console.error("[whatsapp] Auto-broadcast trigger failed:", err));
      } else {
        console.log(
          `[whatsapp] Auto-broadcast suprimido (modo ${getOutboundMode()}).`
        );
      }

      // Set presence to available
      try {
        await wa.sock?.sendPresenceUpdate("available");
      } catch {}

      // Upload pre-keys if low (prevents encryption issues)
      try {
        const sockAny = wa.sock as unknown as {
          uploadPreKeys: (count?: number) => Promise<void>;
        };
        if (typeof sockAny.uploadPreKeys === "function") {
          await sockAny.uploadPreKeys(300);
          console.log("[whatsapp] Pre-keys uploaded (300)");
        }
      } catch (err) {
        console.log("[whatsapp] Pre-key upload skipped:", (err as Error).message);
      }

      // Pre-warm sessions for all verified users (prevents "aguardando mensagem").
      //
      // ⚠️ Só com envio proativo liberado. Um cliente WhatsApp real só faz
      // presenceSubscribe quando o humano ABRE a conversa; varrer 35 números em
      // rajada logo ao conectar é assinatura comportamental de automação — e não
      // serve pra nada num modo em que só respondemos quem nos escreveu (a
      // sessão de cripto do interlocutor se estabelece na própria conversa).
      if (isProactiveOutboundAllowed()) {
        warmupVerifiedUsers(wa.sock).catch((err) => {
          console.log("[whatsapp] Pre-warm failed:", (err as Error).message);
        });
      } else {
        console.log(`[whatsapp] Pre-warm suprimido (modo ${getOutboundMode()}).`);
      }

      // Auto-register bot handler if not already set
      if (!wa.messageHandler) {
        try {
          const { handleIncomingMessage } = await import("@/lib/whatsapp-bot");
          wa.messageHandler = (msg, jid) => {
            handleIncomingMessage(msg, jid).catch((err) => {
              console.error("[whatsapp] Bot handler error:", err);
            });
          };
          console.log("[whatsapp] Bot handler auto-registered on connect.");
        } catch (err) {
          console.error("[whatsapp] Failed to auto-register bot handler:", err);
        }
      }
    }
  });

  return wa.sock;
}

/**
 * Pre-warm encryption sessions for all verified WhatsApp users.
 * Sends presenceSubscribe to each user, staggered to avoid rate-limiting.
 * This prevents "aguardando mensagem" on first notification after server restart.
 */
async function warmupVerifiedUsers(sock: WASocket): Promise<void> {
  try {
    const { prisma } = await import("@/lib/db");
    const users = await prisma.settings.findMany({
      where: { whatsappVerified: true, whatsappOptIn: true },
      select: { whatsappPhone: true },
    });

    if (users.length === 0) return;
    console.log(`[whatsapp] Pre-warming ${users.length} verified users...`);

    let warmed = 0;
    for (const user of users) {
      if (!user.whatsappPhone) continue;
      try {
        const jid = user.whatsappPhone.replace("+", "") + "@s.whatsapp.net";
        await sock.presenceSubscribe(jid);
        warmed++;
        // Stagger: 200ms between each to avoid rate-limiting
        if (warmed % 10 === 0) {
          await new Promise((r) => setTimeout(r, 2000));
        } else {
          await new Promise((r) => setTimeout(r, 200));
        }
      } catch {}
    }
    console.log(`[whatsapp] Pre-warmed ${warmed}/${users.length} users`);
  } catch (err) {
    console.error("[whatsapp] Warmup error:", err);
  }
}

export function isValidE164(phone: string): boolean {
  return /^\+[1-9]\d{10,14}$/.test(phone);
}

export function normalizePhone(phone: string): string {
  let cleaned = phone.replace(/[\s\-()]/g, "");
  if (!cleaned.startsWith("+")) cleaned = `+${cleaned}`;
  return cleaned;
}

function phoneToJid(phone: string): string {
  return phone.replace("+", "") + "@s.whatsapp.net";
}

// Session assertion cache — avoids re-asserting for recently contacted JIDs
const sessionCache = new Map<string, number>();
const SESSION_CACHE_TTL = 5 * 60 * 1000; // 5 minutes (short to keep device list fresh)

/**
 * Assert encryption session for a JID before sending.
 * Prevents "aguardando mensagem" on the recipient's side.
 */
export async function assertSessionForJid(
  sock: WASocket,
  jid: string,
  cache?: Map<string, number>,
  ttl = SESSION_CACHE_TTL
): Promise<string> {
  const effectiveCache = cache ?? sessionCache;
  const now = Date.now();
  const lastAsserted = effectiveCache.get(jid);

  if (lastAsserted && now - lastAsserted < ttl) {
    return jid; // Already asserted recently
  }

  try {
    // Resolve the correct JID via onWhatsApp (handles LID format)
    const phone = jid.replace("@s.whatsapp.net", "");
    const waResults = await sock.onWhatsApp(phone);
    const resolvedJid = waResults?.[0]?.jid || jid;

    // Force device list refresh via presence subscription
    try {
      await sock.presenceSubscribe(resolvedJid);
    } catch {}

    // Pre-establish encryption sessions for ALL devices (non-destructive)
    const sockAny = sock as unknown as {
      assertSessions: (jids: string[], force: boolean) => Promise<boolean>;
    };
    if (typeof sockAny.assertSessions === "function") {
      await sockAny.assertSessions([resolvedJid], false);
    }

    effectiveCache.set(resolvedJid, Date.now());
    if (resolvedJid !== jid) {
      effectiveCache.set(jid, Date.now());
    }
    return resolvedJid;
  } catch (err) {
    console.log(`[whatsapp] Session assertion warning for ${jid}:`, err);
    return jid;
  }
}

// WhatsApp rate limiter — max 50 messages per minute (platform limit is ~60)
let messageSentTimestamps: number[] = [];
const WA_RATE_LIMIT = 50;
const WA_RATE_WINDOW = 60_000;

// ─── Warm-up ramp ───────────────────────────────────────────────────────
// Sessão recém-escaneada = número com reputação zerada aos olhos do WhatsApp.
// Rajadas logo após conectar são o gatilho clássico de ban. O início do
// warm-up é persistido em whatsapp-session/warmup.json — clearSession()
// apaga o diretório inteiro, então todo QR novo reinicia a rampa sozinho.
const WARMUP_PATH = path.join(SESSION_PATH, "warmup.json");
let warmupStartedAtCache: number | null = null;

function getWarmupStartedAt(): number {
  if (warmupStartedAtCache) return warmupStartedAtCache;
  try {
    if (fs.existsSync(WARMUP_PATH)) {
      const { startedAt } = JSON.parse(fs.readFileSync(WARMUP_PATH, "utf-8"));
      if (typeof startedAt === "number" && startedAt > 0) {
        warmupStartedAtCache = startedAt;
        return startedAt;
      }
    }
  } catch {}
  const now = Date.now();
  try {
    fs.mkdirSync(SESSION_PATH, { recursive: true });
    fs.writeFileSync(WARMUP_PATH, JSON.stringify({ startedAt: now }));
  } catch {}
  warmupStartedAtCache = now;
  return now;
}

/** Estágio da rampa: limite/min + gap mínimo (com jitter) entre mensagens. */
function getWarmupStage(): { maxPerMin: number; gapMinMs: number; gapMaxMs: number } {
  const hours = (Date.now() - getWarmupStartedAt()) / 3_600_000;
  if (hours < 48) return { maxPerMin: 3, gapMinMs: 20_000, gapMaxMs: 40_000 };
  if (hours < 96) return { maxPerMin: 8, gapMinMs: 8_000, gapMaxMs: 15_000 };
  if (hours < 168) return { maxPerMin: 20, gapMinMs: 3_000, gapMaxMs: 6_000 };
  return { maxPerMin: WA_RATE_LIMIT, gapMinMs: 0, gapMaxMs: 0 };
}

/** Idade da sessão warm-up em horas, ou null se não há sessão (read-only). */
export function getWarmupAgeHours(): number | null {
  try {
    if (fs.existsSync(WARMUP_PATH)) {
      const { startedAt } = JSON.parse(fs.readFileSync(WARMUP_PATH, "utf-8"));
      if (typeof startedAt === "number" && startedAt > 0) {
        return (Date.now() - startedAt) / 3_600_000;
      }
    }
  } catch {}
  return null;
}

let lastSendAt = 0;

async function waitForRateLimit(): Promise<void> {
  const stage = getWarmupStage();
  const limit = Math.min(WA_RATE_LIMIT, stage.maxPerMin);
  const now = Date.now();
  messageSentTimestamps = messageSentTimestamps.filter((t) => now - t < WA_RATE_WINDOW);
  if (messageSentTimestamps.length >= limit) {
    const oldestInWindow = messageSentTimestamps[0];
    const waitMs = oldestInWindow + WA_RATE_WINDOW - now + 100;
    console.log(`[whatsapp] Rate limit (${limit}/min): waiting ${waitMs}ms before sending`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  // Gap mínimo com jitter entre mensagens consecutivas — espaça a rajada
  // dentro da janela do minuto (50 permitidas ≠ 50 de uma vez).
  if (stage.gapMaxMs > 0) {
    const gap = stage.gapMinMs + Math.random() * (stage.gapMaxMs - stage.gapMinMs);
    const sinceLast = Date.now() - lastSendAt;
    if (sinceLast < gap) {
      await new Promise((r) => setTimeout(r, gap - sinceLast));
    }
  }
  lastSendAt = Date.now();
  messageSentTimestamps.push(lastSendAt);
}

/**
 * Send a message using generateWAMessage + assertSessions(force) + relayMessage.
 *
 * This replicates what Baileys' retry handler does (which WORKS):
 * 1. assertSessions(force: true) — fetch fresh encryption keys for ALL devices
 * 2. relayMessage with useUserDevicesCache: false — fetch fresh device list
 *
 * Without step 1, the phone device may have a stale Signal session,
 * causing "aguardando mensagem" until the retry handler fixes it.
 */
async function sendWithFreshDevices(
  jid: string,
  text: string
): Promise<{ key?: { id?: string } }> {
  if (!wa.sock || wa.connectionState !== "open") {
    throw new Error("WhatsApp not connected");
  }

  const sock = wa.sock;
  const userJid = sock.user?.id;
  if (!userJid) throw new Error("User JID not available");

  const sendStart = Date.now();

  // Access internal Baileys methods
  const sockAny = sock as unknown as {
    assertSessions: (jids: string[], force: boolean) => Promise<boolean>;
    relayMessage: (
      jid: string,
      message: proto.IMessage,
      opts: {
        messageId?: string;
        useUserDevicesCache?: boolean;
        participant?: { jid: string; count: number };
      }
    ) => Promise<string>;
  };

  // Step 1: Subscribe to presence — warms connection and refreshes device list
  try {
    await sock.presenceSubscribe(jid);
  } catch {}

  // Step 2: Generate the message
  const msgId = generateMessageIDV2(userJid);
  const fullMsg = await generateWAMessage(jid, { text }, {
    logger: baileysLogger,
    userJid,
    messageId: msgId,
  });

  // Step 3: Clear device cache to force fresh device list fetch
  const jidUser = jid.split("@")[0];
  try {
    userDevicesCache.del(jidUser);
  } catch {}

  // Step 4: Force fresh encryption sessions for recipient
  // This is the KEY fix — same as what the retry handler does in sendMessagesAgain()
  // Without this, existing stale sessions cause "aguardando mensagem"
  try {
    await sockAny.assertSessions([jid], true);
    console.log(`[whatsapp] Fresh sessions asserted for ${jid}`);
  } catch (err) {
    console.log(`[whatsapp] assertSessions warning:`, (err as Error).message);
  }

  // Step 5: Relay with fresh device list (useUserDevicesCache=false)
  await sockAny.relayMessage(jid, fullMsg.message!, {
    messageId: fullMsg.key.id!,
    useUserDevicesCache: false,
  });

  const elapsed = Date.now() - sendStart;
  console.log(`[whatsapp] Sent to ${jid} (${elapsed}ms) msgId=${fullMsg.key.id} [freshSessions+freshDevices]`);

  // Store for retry handler (backup in case retry is still needed)
  if (fullMsg.key.id && fullMsg.message) {
    storeMessage(fullMsg.key.id, fullMsg.message);
  }

  // Emit own message event so it shows in chat
  if (sock.ev) {
    sock.ev.emit("messages.upsert", {
      messages: [fullMsg],
      type: "append",
      requestId: fullMsg.key.id!,
    });
  }

  return { key: { id: fullMsg.key.id || undefined } };
}

async function sendWithRetry(
  jid: string,
  text: string,
  maxRetries = 3
): Promise<{ key?: { id?: string } }> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await sendWithFreshDevices(jid, text);
    } catch (err) {
      if (attempt === maxRetries) throw err;
      const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 8000);
      console.warn(`[whatsapp] Send attempt ${attempt} failed, retrying in ${backoffMs}ms:`, err);
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw new Error("Max retries exceeded");
}

/**
 * Para números brasileiros com 9 após o DDD, verifica quais formatos existem no WhatsApp.
 * Retorna { phoneToSave, phonesToSend }:
 * - phoneToSave: número a salvar no banco (o que existe, ou o digitado como fallback)
 * - phonesToSend: lista de números para enviar o OTP (pode ter 1 ou 2)
 */
export async function resolveBrazilianPhone(
  phone: string
): Promise<{ phoneToSave: string; phonesToSend: string[] }> {
  const fallback = { phoneToSave: phone, phonesToSend: [phone] };

  if (!phone.startsWith("+55") || phone.length !== 14 || phone[5] !== "9") {
    return fallback; // Não é caso de ambiguidade
  }

  if (!wa.sock || wa.connectionState !== "open") {
    return fallback; // WhatsApp offline
  }

  const altPhone = phone.slice(0, 5) + phone.slice(6); // sem o 9

  try {
    const [primaryResults, altResults] = await Promise.all([
      wa.sock.onWhatsApp(phone.replace("+", "")),
      wa.sock.onWhatsApp(altPhone.replace("+", "")),
    ]);

    const primaryExists = !!primaryResults?.[0]?.exists;
    const altExists = !!altResults?.[0]?.exists;

    if (primaryExists && altExists) {
      // Ambos existem — salva o SEM 9 (é o que realmente entrega) e envia para os dois
      console.log(`[whatsapp] Both ${phone} and ${altPhone} exist on WhatsApp — saving without-9, sending to both`);
      return { phoneToSave: altPhone, phonesToSend: [altPhone, phone] };
    } else if (altExists) {
      // Só o sem-9 existe — usa ele
      console.log(`[whatsapp] Resolved ${phone} → ${altPhone} (only alt exists on WhatsApp)`);
      return { phoneToSave: altPhone, phonesToSend: [altPhone] };
    } else if (primaryExists) {
      return { phoneToSave: phone, phonesToSend: [phone] };
    }
  } catch (err) {
    console.log(`[whatsapp] resolveBrazilianPhone lookup failed:`, (err as Error).message);
  }

  return fallback; // Não conseguiu verificar, retorna original
}

export async function sendTextMessage(
  phone: string,
  text: string,
  opts: { kind?: OutboundKind } = {}
) {
  // Default `proactive`: qualquer call site novo que esqueça de se declarar cai
  // no lado seguro do gate em vez de virar mais uma mensagem não solicitada.
  const kind = opts.kind ?? "proactive";
  if (!isOutboundAllowed(kind)) {
    incrementCounter("whatsapp_messages_blocked_total");
    throw new WhatsAppOutboundBlockedError(kind, getOutboundMode());
  }

  const sendStart = performance.now();

  // Try pool first (if available) — distributes load across numbers
  try {
    const { sendViaPool } = await import("@/lib/whatsapp-pool");
    const poolResult = await sendViaPool(phone, text);
    if (poolResult.sent) {
      incrementCounter("whatsapp_messages_sent_total");
      recordLatency("whatsapp_send_latency_ms", performance.now() - sendStart);
      console.log(`[whatsapp] Sent via pool number ${poolResult.numberId}`);
      return { key: { id: poolResult.numberId } };
    }
  } catch {
    // Pool not available, fall through to primary
  }

  // Fall back to primary number
  return sendTextMessagePrimary(phone, text, { kind, sendStart });
}

/**
 * Envia SEMPRE pelo número principal (ignora o pool). Use para avisos de
 * serviço/comunicados em que o remetente precisa ser o número que o usuário
 * já conhece e tem salvo.
 */
export async function sendTextMessagePrimary(
  phone: string,
  text: string,
  opts: { kind?: OutboundKind; sendStart?: number } = {}
) {
  const kind = opts.kind ?? "proactive";
  const sendStart = opts.sendStart ?? performance.now();

  if (!isOutboundAllowed(kind)) {
    incrementCounter("whatsapp_messages_blocked_total");
    throw new WhatsAppOutboundBlockedError(kind, getOutboundMode());
  }

  if (!wa.sock || wa.connectionState !== "open") {
    incrementCounter("whatsapp_messages_failed_total");
    throw new Error("WhatsApp not connected");
  }
  await waitForRateLimit();
  const jid = phoneToJid(phone);
  try {
    const result = await sendWithRetry(jid, text);
    incrementCounter("whatsapp_messages_sent_total");
    recordLatency("whatsapp_send_latency_ms", performance.now() - sendStart);
    return result;
  } catch (err) {
    incrementCounter("whatsapp_messages_failed_total");
    throw err;
  }
}

/**
 * Caminho de RESPOSTA do bot (mensagem que o usuário provocou). Continua ativo
 * no modo replies-only — é justamente o uso que queremos preservar.
 */
export async function sendMessageToJid(jid: string, text: string) {
  // Só barra em 'off' (silêncio total); 'replies-only' permite responder.
  if (!isOutboundAllowed("reply")) {
    incrementCounter("whatsapp_messages_blocked_total");
    throw new WhatsAppOutboundBlockedError("reply", getOutboundMode());
  }

  if (!wa.sock || wa.connectionState !== "open") {
    throw new Error("WhatsApp not connected");
  }

  await waitForRateLimit();

  // Ensure we're sending to a phone JID, not a LID
  let targetJid = jid;
  if (jid.endsWith("@lid")) {
    const resolved = wa.lidToJid.get(jid);
    if (resolved) targetJid = resolved;
  }

  console.log(`[whatsapp] Sending to ${targetJid}: "${text.substring(0, 50)}..."`);
  return sendWithRetry(targetJid, text);
}

export async function downloadAudio(msg: proto.IWebMessageInfo): Promise<Buffer> {
  if (!wa.sock) throw new Error("WhatsApp not connected");
  const stream = await downloadMediaMessage(msg, "buffer", {});
  return stream as Buffer;
}

export async function downloadImage(msg: proto.IWebMessageInfo): Promise<Buffer> {
  if (!wa.sock) throw new Error("WhatsApp not connected");
  const stream = await downloadMediaMessage(msg, "buffer", {});
  return stream as Buffer;
}
