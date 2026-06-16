export async function register() {
  // Only run on the server (not edge)
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  // ─── WhatsApp auto-reconnect (OPCIONAL) ───────────────────────────────
  // Push (FCM/APNs) e WhatsApp são canais independentes. O WhatsApp só conecta
  // se houver sessão salva; sua ausência ou queda NÃO impede o cron de
  // notificações abaixo de rodar — o processor entrega via push de qualquer jeito.
  try {
    const fs = await import("fs");
    const path = await import("path");
    const sessionPath = path.join(process.cwd(), "whatsapp-session", "creds.json");

    if (fs.existsSync(sessionPath)) {
      console.log("[instrumentation] WhatsApp session found. Auto-reconnecting...");
      const { connectWhatsApp, setMessageHandler } = await import("@/lib/whatsapp");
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
    } else {
      console.log("[instrumentation] No WhatsApp session found. Skipping auto-connect.");
    }
  } catch (err) {
    console.error("[instrumentation] WhatsApp auto-reconnect failed:", err);
  }

  // ─── Notification cron (INDEPENDENTE do WhatsApp) ─────────────────────
  // Roda sempre, conectado ou não ao WhatsApp. O processor resolve o canal por
  // usuário (push e/ou WhatsApp) e já trata WhatsApp offline internamente
  // (push-only + adia agendamentos só-WhatsApp). Não gateamos mais por
  // getConnectionState(): push precisa sair mesmo com o WhatsApp fora.
  try {
    const {
      scheduleNotificationsForAllUsers,
      processScheduledNotifications,
      cleanupOldData,
      pauseInactiveUsers,
    } = await import("@/lib/notification-engine");

    console.log("[instrumentation] Notification cron started.");

    // Run immediately
    scheduleNotificationsForAllUsers().catch(console.error);
    processScheduledNotifications().catch(console.error);

    // Schedule intervals
    setInterval(() => {
      scheduleNotificationsForAllUsers().catch(console.error);
    }, 5 * 60 * 1000); // every 5min

    setInterval(() => {
      processScheduledNotifications().catch(console.error);
    }, 1 * 60 * 1000); // every 1min

    setInterval(() => {
      cleanupOldData().catch(console.error);
    }, 60 * 60 * 1000); // every 1h

    // Dunning: check past_due users and send payment recovery messages
    const runDunning = () =>
      import("@/lib/dunning").then((m) => m.processDunning()).catch(console.error);
    runDunning();
    setInterval(runDunning, 6 * 60 * 60 * 1000); // every 6h

    // Inactivity: pause notifications for users inactive 7+ days
    const runInactivity = () => pauseInactiveUsers().catch(console.error);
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
  } catch (err) {
    console.error("[instrumentation] Notification cron failed to start:", err);
  }
}
