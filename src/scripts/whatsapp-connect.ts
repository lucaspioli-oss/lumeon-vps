/**
 * WhatsApp Connection Script
 *
 * Run: npx tsx src/scripts/whatsapp-connect.ts
 *
 * Mostra o QR code no terminal para escanear com o celular.
 * Após conectar, a sessão é salva em ./whatsapp-session/
 * e o notification-cron.ts pode usar para enviar mensagens.
 */

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import path from "path";

const SESSION_PATH = path.join(process.cwd(), "whatsapp-session");

async function connect() {
  const { state, saveCreds } = await useMultiFileAuthState(SESSION_PATH);
  const { version } = await fetchLatestBaileysVersion();

  console.log("\n  Lumeon WhatsApp Connector");
  console.log("  ========================\n");
  console.log(`  Baileys version: ${version.join(".")}`);
  console.log(`  Session path: ${SESSION_PATH}\n`);

  const sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: true,
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      console.log("\n  Escaneie o QR code acima com o WhatsApp:");
      console.log("  WhatsApp > Dispositivos vinculados > Vincular dispositivo\n");
    }

    if (connection === "close") {
      const reason = (lastDisconnect?.error as Boom)?.output?.statusCode;
      if (reason === DisconnectReason.loggedOut) {
        console.log("\n  Desconectado (logout). Rode novamente para gerar novo QR.\n");
        process.exit(0);
      } else {
        console.log(`\n  Conexão perdida (${reason}). Reconectando...\n`);
        setTimeout(connect, 3000);
      }
    } else if (connection === "open") {
      const me = sock.user;
      console.log("\n  ========================================");
      console.log("  CONECTADO COM SUCESSO!");
      console.log(`  Número: ${me?.id?.split(":")[0]?.replace("@s.whatsapp.net", "")}`);
      console.log(`  Nome: ${me?.name || "N/A"}`);
      console.log("  ========================================");
      console.log("\n  Sessão salva. Pode fechar este terminal.");
      console.log("  O cron de notificações usará esta sessão.\n");

      // Send test message to self
      const selfJid = me?.id;
      if (selfJid) {
        sock.sendMessage(selfJid, {
          text: "Lumeon WhatsApp conectado com sucesso! As notificações estão ativas.",
        }).catch(() => {});
      }
    }
  });
}

connect();
