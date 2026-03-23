/**
 * Notification Cron — Processo standalone
 *
 * Rodar com: npx tsx src/scripts/notification-cron.ts
 *
 * - Conecta ao WhatsApp via sessão salva
 * - A cada 5min: pre-computa schedules do dia
 * - A cada 1min: processa schedules pendentes (envia msgs)
 * - A cada 1h: cleanup de dados antigos
 */

import { connectWhatsApp, getConnectionState } from "../lib/whatsapp";
import {
  scheduleNotificationsForAllUsers,
  processScheduledNotifications,
  cleanupOldData,
} from "../lib/notification-engine";

function log(msg: string) {
  console.log(`[${new Date().toISOString()}] ${msg}`);
}

async function runScheduler() {
  if (getConnectionState() !== "open") return;
  try {
    await scheduleNotificationsForAllUsers();
  } catch (err) {
    console.error("[scheduler]", err);
  }
}

async function runProcessor() {
  if (getConnectionState() !== "open") return;
  try {
    await processScheduledNotifications();
  } catch (err) {
    console.error("[processor]", err);
  }
}

async function runCleanup() {
  try {
    await cleanupOldData();
    log("Cleanup completed");
  } catch (err) {
    console.error("[cleanup]", err);
  }
}

async function main() {
  log("Notification cron starting...");

  // Connect to WhatsApp using saved session
  await connectWhatsApp();
  log("WhatsApp connecting...");

  // Wait for connection
  await new Promise<void>((resolve) => {
    const check = setInterval(() => {
      if (getConnectionState() === "open") {
        clearInterval(check);
        resolve();
      }
    }, 1000);
  });

  log("WhatsApp connected! Starting cron jobs...");

  // Run immediately
  runScheduler();
  runProcessor();

  // Schedule intervals
  setInterval(runScheduler, 5 * 60 * 1000);   // every 5min
  setInterval(runProcessor, 1 * 60 * 1000);    // every 1min
  setInterval(runCleanup, 60 * 60 * 1000);     // every 1h
}

main().catch(console.error);
