export async function register() {
  // Only run on the server (not edge)
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const fs = await import("fs");
    const path = await import("path");
    const sessionPath = path.join(process.cwd(), "whatsapp-session", "creds.json");

    // Auto-reconnect WhatsApp if session exists
    if (fs.existsSync(sessionPath)) {
      console.log("[instrumentation] WhatsApp session found. Auto-reconnecting...");
      try {
        const { connectWhatsApp, getConnectionState, setMessageHandler } = await import("@/lib/whatsapp");
        await connectWhatsApp(false);

        // Register WhatsApp bot message handler
        const { handleIncomingMessage } = await import("@/lib/whatsapp-bot");
        setMessageHandler((msg, jid) => {
          handleIncomingMessage(msg, jid).catch((err) => {
            console.error("[instrumentation] Bot handler error:", err);
          });
        });
        console.log("[instrumentation] WhatsApp bot handler registered.");

        // Initialize WhatsApp pool (additional sender numbers)
        try {
          const { initPool } = await import("@/lib/whatsapp-pool");
          await initPool();
          console.log("[instrumentation] WhatsApp pool initialized.");
        } catch (err) {
          console.error("[instrumentation] WhatsApp pool init failed:", err);
        }

        // Start notification cron after WhatsApp connects
        const {
          scheduleNotificationsForAllUsers,
          processScheduledNotifications,
          cleanupOldData,
        } = await import("@/lib/notification-engine");

        const startCron = () => {
          console.log("[instrumentation] Notification cron started.");

          // Run immediately
          scheduleNotificationsForAllUsers().catch(console.error);
          processScheduledNotifications().catch(console.error);

          // Schedule intervals
          setInterval(() => {
            if (getConnectionState() === "open") {
              scheduleNotificationsForAllUsers().catch(console.error);
            }
          }, 5 * 60 * 1000); // every 5min

          setInterval(() => {
            if (getConnectionState() === "open") {
              processScheduledNotifications().catch(console.error);
            }
          }, 1 * 60 * 1000); // every 1min

          setInterval(() => {
            cleanupOldData().catch(console.error);
          }, 60 * 60 * 1000); // every 1h

          // Dunning: check past_due users and send payment recovery messages
          const runDunning = () => import("@/lib/dunning").then(m => m.processDunning()).catch(console.error);
          runDunning();
          setInterval(runDunning, 6 * 60 * 60 * 1000); // every 6h

          // Inactivity: pause notifications for users inactive 7+ days
          const runInactivity = () => import("@/lib/notification-engine").then(m => m.pauseInactiveUsers()).catch(console.error);
          setTimeout(runInactivity, 30 * 1000); // 30s after startup
          setInterval(runInactivity, 24 * 60 * 60 * 1000); // every 24h

          // Finance alerts: avalia orçamentos e gastos incomuns para todos
          // os usuários ativos. 5 min após boot e depois a cada 1h.
          const runFinanceAlerts = () =>
            import("@/lib/finance/alerts")
              .then((m) => m.evaluateAlertsForAllUsers())
              .then((res) =>
                console.log(
                  `[finance-alerts] avaliados ${res.users} usuários, ${res.alerts} alertas novos`,
                ),
              )
              .catch(console.error);
          setTimeout(runFinanceAlerts, 5 * 60 * 1000);
          setInterval(runFinanceAlerts, 60 * 60 * 1000);
        };

        // Wait for connection then start cron
        if (getConnectionState() === "open") {
          startCron();
        } else {
          const check = setInterval(() => {
            if (getConnectionState() === "open") {
              clearInterval(check);
              startCron();
            }
          }, 2000);
          // Timeout after 30s if doesn't connect
          setTimeout(() => clearInterval(check), 30000);
        }
      } catch (err) {
        console.error("[instrumentation] WhatsApp auto-reconnect failed:", err);
      }
    } else {
      console.log("[instrumentation] No WhatsApp session found. Skipping auto-connect.");
    }
  }
}
