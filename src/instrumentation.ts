export async function register() {
  // A guarda precisa ser um `if` POSITIVO envolvendo todo o corpo, não um
  // early return: o Next substitui `process.env.NEXT_RUNTIME` por uma constante
  // em build e elimina o bloco inteiro no bundle Edge — junto com os
  // `await import(...)` de dentro. Com early return, os imports continuavam no
  // grafo do Edge e o webpack tentava resolver `tls`/`net`/`stream` do
  // firebase-admin (via dunning → user-channels → push), quebrando o build.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // ─── WhatsApp: nada a conectar no boot (Cloud API) ────────────────────
    // O auto-reconnect que existia aqui era do Baileys: procurava
    // `whatsapp-session/creds.json`, subia o socket e registrava o handler do
    // bot. Na Cloud API não há sessão nem socket — a entrada chega por HTTP em
    // `/api/whatsapp/webhook`, que chama `handleIncomingMessage` diretamente, e
    // a saída é uma chamada à Graph API. Desativado em 07/ago/2026 junto com a
    // aposentadoria do transporte Baileys (`legacy/whatsapp-baileys/`).
    //
    // Push (FCM/APNs) e WhatsApp seguem independentes: o cron abaixo roda de
    // qualquer forma.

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
}
