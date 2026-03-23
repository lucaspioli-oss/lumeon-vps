/**
 * WhatsApp Multi-Number Pool Manager
 *
 * Manages multiple WhatsApp numbers for sending notifications at scale.
 * Each number has its own Baileys connection and warmup tracking.
 *
 * Architecture:
 * - PRIMARY number (whatsapp.ts): handles bot messages + sends
 * - POOL numbers (this file): send-only, for scaling notifications
 * - Routing: fixed user-to-number mapping (30 users/number, by creation date)
 * - Fallback: if pool number is down, use primary
 * - Warmup: new numbers start at 20 msg/day, increase 20/day to max 150
 */

import makeWASocket, {
  useMultiFileAuthState,
  makeCacheableSignalKeyStore,
  DisconnectReason,
  fetchLatestBaileysVersion,
  WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import QRCode from "qrcode";
import NodeCache from "node-cache";
import pino from "pino";
import path from "path";
import fs from "fs";

const poolLogger = pino({ level: "silent" });

// ─── Types ──────────────────────────────────────────────

interface PoolNumber {
  id: string;
  phone: string | null; // Set after first connection
  name: string | null;
  addedAt: string; // ISO date
  warmupStartDate: string; // ISO date — when warmup began
  enabled: boolean;
  label: string; // Human-friendly label (e.g., "Número 2 - Notificações")
}

interface PoolNumberState {
  sock: WASocket | null;
  connectionState: "disconnected" | "connecting" | "open";
  latestQR: string | null;
  autoReconnect: boolean;
  messagesToday: number;
  lastMessageDate: string; // YYYY-MM-DD
  errors: { at: string; message: string }[];
}

interface PoolConfig {
  numbers: PoolNumber[];
}

// ─── Constants ──────────────────────────────────────────

const POOL_DIR = path.join(process.cwd(), "whatsapp-pool");
const POOL_CONFIG_PATH = path.join(POOL_DIR, "pool-config.json");

// Warmup: start at 20 msgs/day, increase by 20/day, max 150
const WARMUP_START = 20;
const WARMUP_INCREMENT = 20;
const WARMUP_MAX = 150;

// Rate limit per number: messages per minute
const PER_NUMBER_RATE_LIMIT = 15; // Conservative — 15/min per number

// ─── Global State ───────────────────────────────────────

interface PoolGlobal {
  config: PoolConfig;
  states: Map<string, PoolNumberState>;
  initialized: boolean;
  rateLimits: Map<string, number[]>; // numberId → timestamps
  sessionCaches: Map<string, Map<string, number>>; // numberId → jid→timestamp
}

const g = globalThis as typeof globalThis & { __waPool?: PoolGlobal };
if (!g.__waPool) {
  g.__waPool = {
    config: { numbers: [] },
    states: new Map(),
    initialized: false,
    rateLimits: new Map(),
    sessionCaches: new Map(),
  };
}
const pool = g.__waPool;

/** Get or create per-number session cache */
function getSessionCache(numberId: string): Map<string, number> {
  let cache = pool.sessionCaches.get(numberId);
  if (!cache) {
    cache = new Map();
    pool.sessionCaches.set(numberId, cache);
  }
  return cache;
}

// ─── Config Management ─────────────────────────────────

function loadConfig(): PoolConfig {
  try {
    if (fs.existsSync(POOL_CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(POOL_CONFIG_PATH, "utf-8"));
    }
  } catch {}
  return { numbers: [] };
}

function saveConfig() {
  try {
    fs.mkdirSync(POOL_DIR, { recursive: true });
    fs.writeFileSync(POOL_CONFIG_PATH, JSON.stringify(pool.config, null, 2));
  } catch (err) {
    console.error("[wa-pool] Failed to save config:", err);
  }
}

// ─── Warmup Calculation ─────────────────────────────────

function getDailyLimit(warmupStartDate: string): number {
  const start = new Date(warmupStartDate);
  const now = new Date();
  const daysSinceStart = Math.floor((now.getTime() - start.getTime()) / (24 * 60 * 60 * 1000));
  return Math.min(WARMUP_MAX, WARMUP_START + daysSinceStart * WARMUP_INCREMENT);
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ─── Per-Number Rate Limiting ──────────────────────────

function checkNumberRateLimit(numberId: string): boolean {
  const now = Date.now();
  let timestamps = pool.rateLimits.get(numberId) || [];
  timestamps = timestamps.filter((t) => now - t < 60_000);
  pool.rateLimits.set(numberId, timestamps);
  return timestamps.length < PER_NUMBER_RATE_LIMIT;
}

function recordNumberSend(numberId: string) {
  const timestamps = pool.rateLimits.get(numberId) || [];
  timestamps.push(Date.now());
  pool.rateLimits.set(numberId, timestamps);
}

// ─── Connection Management ──────────────────────────────

function getSessionPath(numberId: string): string {
  return path.join(POOL_DIR, `session-${numberId}`);
}

async function connectPoolNumber(numberId: string): Promise<void> {
  const config = pool.config.numbers.find((n) => n.id === numberId);
  if (!config || !config.enabled) return;

  let state = pool.states.get(numberId);
  if (!state) {
    state = {
      sock: null,
      connectionState: "disconnected",
      latestQR: null,
      autoReconnect: true,
      messagesToday: 0,
      lastMessageDate: todayStr(),
      errors: [],
    };
    pool.states.set(numberId, state);
  }

  if (state.connectionState === "open" || state.connectionState === "connecting") return;

  const sessionPath = getSessionPath(numberId);
  fs.mkdirSync(sessionPath, { recursive: true });

  try {
    const { state: authState, saveCreds } = await useMultiFileAuthState(sessionPath);
    const { version } = await fetchLatestBaileysVersion();

    state.connectionState = "connecting";
    state.latestQR = null;

    const poolMsgRetryCache = new NodeCache({ stdTTL: 3600, useClones: false });

    const sock = makeWASocket({
      version,
      auth: {
        creds: authState.creds,
        keys: makeCacheableSignalKeyStore(authState.keys, poolLogger),
      },
      printQRInTerminal: false,
      markOnlineOnConnect: false, // Pool numbers stay invisible
      syncFullHistory: false, // Don't need history
      fireInitQueries: false, // Minimal footprint
      generateHighQualityLinkPreview: false,
      msgRetryCounterCache: poolMsgRetryCache,
      getMessage: async () => ({ conversation: "" }),
    });

    state.sock = sock;

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        try {
          state!.latestQR = await QRCode.toDataURL(qr, { width: 400, margin: 2 });
          console.log(`[wa-pool] QR code generated for number ${numberId}`);
        } catch {
          state!.latestQR = null;
        }
      }

      if (connection === "close") {
        state!.connectionState = "disconnected";
        state!.latestQR = null;
        const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;

        if (reason === DisconnectReason.loggedOut) {
          console.log(`[wa-pool] Number ${numberId} logged out. Clearing session.`);
          state!.sock = null;
          try {
            fs.rmSync(sessionPath, { recursive: true, force: true });
          } catch {}
          // Update config
          config.phone = null;
          config.name = null;
          saveConfig();
        } else if (state!.autoReconnect) {
          console.log(`[wa-pool] Number ${numberId} disconnected (${reason}). Reconnecting in 10s...`);
          state!.sock = null;
          setTimeout(() => {
            if (state!.autoReconnect) connectPoolNumber(numberId).catch(console.error);
          }, 10_000);
        }

        // Record error for monitoring
        state!.errors.push({
          at: new Date().toISOString(),
          message: `Disconnected: reason ${reason}`,
        });
        // Keep only last 20 errors
        if (state!.errors.length > 20) state!.errors = state!.errors.slice(-20);

        // Alert admin
        try {
          const { sendAdminAlert } = await import("@/lib/alerts");
          sendAdminAlert(
            `pool_number_disconnected_${numberId}`,
            "warning",
            `Número do pool "${config.label}" (${config.phone || numberId}) desconectou. Razão: ${reason}`
          ).catch(() => {});
        } catch {}
      } else if (connection === "connecting") {
        state!.connectionState = "connecting";
      } else if (connection === "open") {
        state!.connectionState = "open";
        state!.latestQR = null;
        const me = sock.user;
        const phone = me?.id?.split(":")[0] || null;
        const name = me?.name || null;
        config.phone = phone;
        config.name = name;
        saveConfig();
        console.log(`[wa-pool] Number ${numberId} connected! Phone: ${phone}`);

        try {
          await sock.sendPresenceUpdate("unavailable");
        } catch {}
      }
    });

    // Ignore incoming messages on pool numbers (send-only)
    sock.ev.on("messages.upsert", () => {});
  } catch (err) {
    console.error(`[wa-pool] Failed to connect number ${numberId}:`, err);
    state.connectionState = "disconnected";
    state.errors.push({
      at: new Date().toISOString(),
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

// ─── Pool Initialization ───────────────────────────────

export async function initPool(): Promise<void> {
  if (pool.initialized) return;
  pool.initialized = true;

  pool.config = loadConfig();

  if (pool.config.numbers.length === 0) {
    console.log("[wa-pool] No pool numbers configured.");
    return;
  }

  console.log(`[wa-pool] Initializing ${pool.config.numbers.length} pool number(s)...`);

  // Connect all enabled numbers in parallel
  const promises = pool.config.numbers
    .filter((n) => n.enabled)
    .map((n) => {
      const sessionPath = getSessionPath(n.id);
      if (fs.existsSync(path.join(sessionPath, "creds.json"))) {
        return connectPoolNumber(n.id);
      }
      return Promise.resolve();
    });

  await Promise.allSettled(promises);
}

// ─── Public API ─────────────────────────────────────────

/**
 * Add a new number to the pool. Returns the number ID.
 * After calling this, use `getPoolNumberQR(id)` to get the QR code.
 */
export async function addPoolNumber(label: string): Promise<string> {
  const id = `pool-${Date.now()}`;
  const now = new Date().toISOString().split("T")[0];

  const number: PoolNumber = {
    id,
    phone: null,
    name: null,
    addedAt: new Date().toISOString(),
    warmupStartDate: now,
    enabled: true,
    label,
  };

  pool.config.numbers.push(number);
  saveConfig();

  // Start connection (will generate QR)
  await connectPoolNumber(id);

  console.log(`[wa-pool] Added pool number: ${id} (${label})`);
  return id;
}

/**
 * Remove a number from the pool.
 */
export async function removePoolNumber(numberId: string): Promise<boolean> {
  const state = pool.states.get(numberId);
  if (state?.sock) {
    state.autoReconnect = false;
    try {
      state.sock.end(undefined);
    } catch {}
    state.sock = null;
    state.connectionState = "disconnected";
  }

  // Remove session files
  const sessionPath = getSessionPath(numberId);
  try {
    if (fs.existsSync(sessionPath)) {
      fs.rmSync(sessionPath, { recursive: true, force: true });
    }
  } catch {}

  pool.config.numbers = pool.config.numbers.filter((n) => n.id !== numberId);
  pool.states.delete(numberId);
  saveConfig();

  console.log(`[wa-pool] Removed pool number: ${numberId}`);
  return true;
}

/**
 * Toggle a pool number on/off.
 */
export async function togglePoolNumber(numberId: string, enabled: boolean): Promise<boolean> {
  const config = pool.config.numbers.find((n) => n.id === numberId);
  if (!config) return false;

  config.enabled = enabled;
  saveConfig();

  if (enabled) {
    await connectPoolNumber(numberId);
  } else {
    const state = pool.states.get(numberId);
    if (state?.sock) {
      state.autoReconnect = false;
      try { state.sock.end(undefined); } catch {}
      state.sock = null;
      state.connectionState = "disconnected";
    }
  }

  return true;
}

/**
 * Get QR code for a pool number (for scanning).
 */
export function getPoolNumberQR(numberId: string): string | null {
  return pool.states.get(numberId)?.latestQR || null;
}

/**
 * Reconnect a specific pool number (e.g., after QR scan).
 */
export async function reconnectPoolNumber(numberId: string): Promise<void> {
  const state = pool.states.get(numberId);
  if (state?.sock) {
    try { state.sock.end(undefined); } catch {}
    state.sock = null;
    state.connectionState = "disconnected";
  }
  await connectPoolNumber(numberId);
}

/**
 * Get status of all pool numbers.
 */
export function getPoolStatus(): {
  numbers: {
    id: string;
    label: string;
    phone: string | null;
    name: string | null;
    connectionState: string;
    enabled: boolean;
    hasQR: boolean;
    messagesToday: number;
    dailyLimit: number;
    warmupDay: number;
    lastErrors: { at: string; message: string }[];
  }[];
  totalConnected: number;
  totalMessages: number;
} {
  const today = todayStr();
  const numbers = pool.config.numbers.map((config) => {
    const state = pool.states.get(config.id);
    const dailyLimit = getDailyLimit(config.warmupStartDate);
    const start = new Date(config.warmupStartDate);
    const warmupDay = Math.floor((Date.now() - start.getTime()) / (24 * 60 * 60 * 1000)) + 1;

    // Reset daily counter if new day
    if (state && state.lastMessageDate !== today) {
      state.messagesToday = 0;
      state.lastMessageDate = today;
    }

    return {
      id: config.id,
      label: config.label,
      phone: config.phone,
      name: config.name,
      connectionState: state?.connectionState || "disconnected",
      enabled: config.enabled,
      hasQR: !!(state?.latestQR),
      messagesToday: state?.messagesToday || 0,
      dailyLimit,
      warmupDay,
      lastErrors: (state?.errors || []).slice(-5),
    };
  });

  return {
    numbers,
    totalConnected: numbers.filter((n) => n.connectionState === "open").length,
    totalMessages: numbers.reduce((sum, n) => sum + n.messagesToday, 0),
  };
}

// ─── User-to-Number Mapping ─────────────────────────────
// Fixed mapping: users sorted by creation date, 30 users per number.
// Users 1-30 → pool number 1, 31-60 → pool number 2, etc.
// If assigned number is unavailable, falls back to next available.

const USERS_PER_NUMBER = 30;

// Cache user→number mapping (refreshed every 10 minutes)
let userMappingCache: Map<string, number> | null = null; // phone → numberIndex (0-based)
let userMappingCacheTime = 0;
const USER_MAPPING_CACHE_TTL = 10 * 60 * 1000; // 10 min

async function getUserNumberIndex(recipientPhone: string): Promise<number> {
  const now = Date.now();

  // Refresh cache if expired
  if (!userMappingCache || now - userMappingCacheTime > USER_MAPPING_CACHE_TTL) {
    try {
      const { prisma } = await import("@/lib/db");
      const users = await prisma.settings.findMany({
        where: {
          whatsappPhone: { not: null },
          whatsappVerified: true,
        },
        select: { whatsappPhone: true, userId: true },
        orderBy: { user: { createdAt: "asc" } },
      });

      userMappingCache = new Map();
      users.forEach((u, idx) => {
        if (u.whatsappPhone) {
          userMappingCache!.set(u.whatsappPhone, Math.floor(idx / USERS_PER_NUMBER));
        }
      });
      userMappingCacheTime = now;
    } catch (err) {
      console.error("[wa-pool] Failed to load user mapping:", err);
      if (!userMappingCache) userMappingCache = new Map();
    }
  }

  return userMappingCache.get(recipientPhone) ?? 0;
}

/**
 * Pick the pool number for sending to a recipient.
 * Uses fixed user-to-number mapping: users sorted by creation date,
 * 30 users per number. Falls back to next available if assigned is down.
 * Returns null if no pool numbers available (caller should use primary).
 */
async function pickPoolNumber(recipientPhone: string): Promise<{ numberId: string; state: PoolNumberState } | null> {
  const today = todayStr();

  // Get all available numbers (connected, within limits)
  const available = pool.config.numbers
    .filter((n) => n.enabled)
    .map((n) => {
      const state = pool.states.get(n.id);
      if (!state || state.connectionState !== "open") return null;

      // Reset daily counter if new day
      if (state.lastMessageDate !== today) {
        state.messagesToday = 0;
        state.lastMessageDate = today;
      }

      const dailyLimit = getDailyLimit(n.warmupStartDate);
      if (state.messagesToday >= dailyLimit) return null;
      if (!checkNumberRateLimit(n.id)) return null;

      return { config: n, state, dailyLimit, remaining: dailyLimit - state.messagesToday };
    })
    .filter(Boolean) as { config: PoolNumber; state: PoolNumberState; dailyLimit: number; remaining: number }[];

  if (available.length === 0) return null;

  // Get user's assigned number index
  const targetIndex = await getUserNumberIndex(recipientPhone);

  // Try assigned number first, then fallback to next available
  const totalNumbers = pool.config.numbers.filter((n) => n.enabled).length;
  for (let offset = 0; offset < totalNumbers; offset++) {
    const checkIndex = (targetIndex + offset) % totalNumbers;
    const match = available.find((a) => {
      const enabledNumbers = pool.config.numbers.filter((n) => n.enabled);
      return enabledNumbers.indexOf(a.config) === checkIndex;
    });
    if (match) {
      return { numberId: match.config.id, state: match.state };
    }
  }

  // Shouldn't reach here if available.length > 0, but just in case
  return { numberId: available[0].config.id, state: available[0].state };
}

/**
 * Send a message via pool (if available) or return false to fall back to primary.
 */
export async function sendViaPool(phone: string, text: string): Promise<{ sent: boolean; numberId?: string }> {
  if (pool.config.numbers.length === 0) return { sent: false };

  const rawJid = phone.replace("+", "") + "@s.whatsapp.net";
  const picked = await pickPoolNumber(phone);

  if (!picked) return { sent: false };

  const { numberId, state } = picked;

  try {
    if (!state.sock) return { sent: false };

    await state.sock.sendMessage(rawJid, { text });

    state.messagesToday++;
    recordNumberSend(numberId);

    return { sent: true, numberId };
  } catch (err) {
    console.error(`[wa-pool] Send failed via ${numberId}:`, err);
    state.errors.push({
      at: new Date().toISOString(),
      message: err instanceof Error ? err.message : String(err),
    });
    return { sent: false };
  }
}

/**
 * Get total available capacity across all pool numbers.
 */
export function getPoolCapacity(): { totalDaily: number; remainingToday: number; activeNumbers: number } {
  const today = todayStr();
  let totalDaily = 0;
  let remainingToday = 0;
  let activeNumbers = 0;

  for (const config of pool.config.numbers) {
    if (!config.enabled) continue;
    const state = pool.states.get(config.id);
    if (!state || state.connectionState !== "open") continue;

    if (state.lastMessageDate !== today) {
      state.messagesToday = 0;
      state.lastMessageDate = today;
    }

    const dailyLimit = getDailyLimit(config.warmupStartDate);
    totalDaily += dailyLimit;
    remainingToday += Math.max(0, dailyLimit - state.messagesToday);
    activeNumbers++;
  }

  return { totalDaily, remainingToday, activeNumbers };
}
