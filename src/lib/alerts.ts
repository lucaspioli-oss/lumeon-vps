import { sendTextMessage } from "@/lib/whatsapp";
import { prisma } from "@/lib/db";

type AlertSeverity = "info" | "warning" | "critical";

interface AlertConfig {
  // Cooldown in ms before same alert type can be sent again
  cooldownMs: number;
}

const ALERT_COOLDOWNS: Record<string, AlertConfig> = {
  whatsapp_disconnected: { cooldownMs: 30 * 60 * 1000 }, // 30min
  db_connection_error: { cooldownMs: 15 * 60 * 1000 }, // 15min
  high_error_rate: { cooldownMs: 60 * 60 * 1000 }, // 1h
  voice_overload: { cooldownMs: 30 * 60 * 1000 }, // 30min
  notification_failures: { cooldownMs: 60 * 60 * 1000 }, // 1h
};

const DEFAULT_COOLDOWN_MS = 60 * 60 * 1000; // 1h fallback

// Track last sent time per alert type (in-memory, survives HMR via globalThis)
const g = globalThis as typeof globalThis & {
  __alertCooldowns?: Map<string, number>;
};
if (!g.__alertCooldowns) g.__alertCooldowns = new Map();
const cooldowns = g.__alertCooldowns;

const SEVERITY_EMOJI: Record<AlertSeverity, string> = {
  critical: "🚨",
  warning: "⚠️",
  info: "ℹ️",
};

/**
 * Send an alert to all admin phones via WhatsApp.
 * Deduplicates by type using in-memory cooldowns.
 * NEVER throws — all errors are caught and logged.
 */
export async function sendAdminAlert(
  type: string,
  severity: AlertSeverity,
  message: string
): Promise<boolean> {
  try {
    // 1. Check cooldown
    const now = Date.now();
    const lastSent = cooldowns.get(type);
    const cooldownMs =
      ALERT_COOLDOWNS[type]?.cooldownMs ?? DEFAULT_COOLDOWN_MS;

    if (lastSent && now - lastSent < cooldownMs) {
      console.log(
        `[alerts] Skipped "${type}" — cooldown active (${Math.round((cooldownMs - (now - lastSent)) / 1000)}s remaining)`
      );
      return false;
    }

    // 2. Get admin phones from DB
    const adminEmailsRaw = process.env.ADMIN_EMAILS ?? "";
    const adminEmails = adminEmailsRaw
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean);

    if (adminEmails.length === 0) {
      console.log("[alerts] No ADMIN_EMAILS configured, skipping alert");
      return false;
    }

    const adminSettings = await prisma.settings.findMany({
      where: {
        user: { email: { in: adminEmails } },
        whatsappPhone: { not: null },
        whatsappVerified: true,
      },
      select: { whatsappPhone: true },
    });

    const phones = adminSettings
      .map((s) => s.whatsappPhone)
      .filter((p): p is string => Boolean(p));

    if (phones.length === 0) {
      console.log(
        "[alerts] No admin phones found with verified WhatsApp, skipping alert"
      );
      return false;
    }

    // 3. Format message
    const emoji = SEVERITY_EMOJI[severity];
    const formatted = `${emoji} *LUMEON ALERT* [${severity.toUpperCase()}]\n\n*${type}*\n${message}\n\n_${new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}_`;

    // 4. Send to all admin phones
    const results = await Promise.allSettled(
      // Alerta interno para o admin (poucos números, que conversam com o bot):
      // 'operational' para o monitoramento não morrer junto com os disparos.
      phones.map((phone) => sendTextMessage(phone, formatted, { kind: "operational" }))
    );

    const sent = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;

    // 5. Update cooldown timestamp
    cooldowns.set(type, now);

    // 6. Log
    console.log(
      `[alerts] Sent "${type}" (${severity}) to ${sent}/${phones.length} admins${failed > 0 ? ` (${failed} failed)` : ""}`
    );

    return true;
  } catch (error) {
    console.error("[alerts] Failed to send admin alert:", error);
    return false;
  }
}

/**
 * Check WhatsApp connection state and alert admins accordingly.
 * NEVER throws.
 */
export async function checkAndAlertWhatsAppStatus(
  state: string
): Promise<void> {
  try {
    if (state === "disconnected") {
      await sendAdminAlert(
        "whatsapp_disconnected",
        "critical",
        "A conexão do WhatsApp caiu. Notificações não serão enviadas até reconectar."
      );
    }
    // Reconnection alerts removed — unnecessary noise
  } catch (error) {
    console.error("[alerts] checkAndAlertWhatsAppStatus error:", error);
  }
}
