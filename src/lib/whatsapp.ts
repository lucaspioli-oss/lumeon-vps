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

// User devices cache — moderate TTL to balance freshness vs rate-limiting
// Too short (10s) causes excessive device list refetches → WhatsApp may rate-limit
// Too long (300s default) can serve stale device lists
const userDevicesCache = new NodeCache({ stdTTL: 120, useClones: false });

const SESSION_PATH = path.join(process.cwd(), "whatsapp-session");
const LID_MAP_PATH = path.join(SESSION_PATH, "lid-map.json");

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
}

export async function connectWhatsApp(force = false): Promise<WASocket> {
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

      // Pre-warm sessions for all verified users (prevents "aguardando mensagem")
      warmupVerifiedUsers(wa.sock).catch((err) => {
        console.log("[whatsapp] Pre-warm failed:", (err as Error).message);
      });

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

async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  messageSentTimestamps = messageSentTimestamps.filter((t) => now - t < WA_RATE_WINDOW);
  if (messageSentTimestamps.length >= WA_RATE_LIMIT) {
    const oldestInWindow = messageSentTimestamps[0];
    const waitMs = oldestInWindow + WA_RATE_WINDOW - now + 100;
    console.log(`[whatsapp] Rate limit: waiting ${waitMs}ms before sending`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  messageSentTimestamps.push(Date.now());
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

export async function sendTextMessage(phone: string, text: string) {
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

export async function sendMessageToJid(jid: string, text: string) {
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
