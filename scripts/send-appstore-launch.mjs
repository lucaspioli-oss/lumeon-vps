/**
 * Broadcast de lançamento na App Store.
 *
 * Uso:
 *   node scripts/send-appstore-launch.mjs              → TESTE (envia só p/ ADMIN_TEST)
 *   node scripts/send-appstore-launch.mjs --only x@y   → envia só p/ um e-mail
 *   node scripts/send-appstore-launch.mjs --count      → só mostra quantos receberiam
 *   node scripts/send-appstore-launch.mjs --all --confirm → DISPARO GERAL (todos os usuários)
 *
 * Remetente: noreply@lumeonapp.com  |  Provedor: Resend  |  Rate: ~8/seg
 */
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { PrismaClient } from "@prisma/client";
import { Resend } from "resend";

const __dirname = dirname(fileURLToPath(import.meta.url));
readFileSync(join(__dirname, "../.env"), "utf8").split("\n").forEach((line) => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const resend = new Resend(process.env.RESEND_API_KEY);
const prisma = new PrismaClient();

const FROM = "Lumeon <noreply@lumeonapp.com>";
const SUBJECT = "📱 O Lumeon chegou na App Store";
const APP_STORE_URL = "https://apps.apple.com/app/id6764142153";
const BASE = "https://lumeonapp.com";
const RATE_DELAY_MS = 130; // ~7,7/seg — folga sob o limite Resend (100/seg)
const ADMIN_TEST = "lucas.pioli@gmail.com";

const firstName = (name) => {
  if (!name) return null;
  const f = String(name).trim().split(/\s+/)[0];
  return f && f.length > 1 ? f : null;
};

function buildHtml(name) {
  const fn = firstName(name);
  const hi = fn ? `Oi, ${fn} 👋` : "Oi 👋";
  return `<!DOCTYPE html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>${SUBJECT}</title></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">Agora é oficial: o app do Lumeon já está disponível na App Store. Baixe e leve sua organização no bolso.</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:32px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">

    <!-- Header -->
    <tr><td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
      <div style="display:inline-block;background:rgba(139,92,246,0.18);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
        <span style="font-size:12px;font-weight:700;color:#C4B5FD;letter-spacing:0.12em;text-transform:uppercase;">Lançamento · iOS</span>
      </div>
      <h1 style="margin:0 0 12px;font-size:32px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">O Lumeon chegou na<br>App Store<span style="color:#8B5CF6;">.</span></h1>
      <p style="margin:0;font-size:15px;color:#9AA4B2;line-height:1.5;">Agora é oficial — o app nativo já está disponível para iPhone.</p>
    </td></tr>

    <!-- Body -->
    <tr><td style="padding:36px 40px 8px;">
      <p style="margin:0 0 16px;font-size:16px;color:#EDEDED;line-height:1.6;">${hi}</p>
      <p style="margin:0 0 28px;font-size:15px;color:#C4CBD6;line-height:1.65;">A gente trabalhou pra isso: o Lumeon agora é um app de verdade na <b style="color:#fff;">App Store</b>. Mesmo login, mesma conta — só que mais rápido, mais fluido e sempre a um toque na sua tela inicial.</p>

      <!-- Benefícios -->
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:30px;">
        <tr><td style="padding-bottom:12px;">
          <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 18px;">
            <div style="font-size:20px;margin-bottom:4px;">🔔</div>
            <div style="font-size:14px;font-weight:700;color:#EDEDED;">Notificações nativas</div>
            <div style="font-size:13px;color:#8A8F98;line-height:1.5;">Seus lembretes chegam direto na tela do iPhone, na hora certa.</div>
          </div>
        </td></tr>
        <tr><td style="padding-bottom:12px;">
          <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 18px;">
            <div style="font-size:20px;margin-bottom:4px;">⚡</div>
            <div style="font-size:14px;font-weight:700;color:#EDEDED;">Mais rápido e fluido</div>
            <div style="font-size:13px;color:#8A8F98;line-height:1.5;">Abre num toque, sem navegador no caminho. Experiência de app de verdade.</div>
          </div>
        </td></tr>
        <tr><td>
          <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 18px;">
            <div style="font-size:20px;margin-bottom:4px;">🔁</div>
            <div style="font-size:14px;font-weight:700;color:#EDEDED;">Tudo sincronizado</div>
            <div style="font-size:13px;color:#8A8F98;line-height:1.5;">Hábitos, finanças, agenda e tudo o mais — igualzinho ao que você já usa no site.</div>
          </div>
        </td></tr>
      </table>

      <!-- CTA App Store -->
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;">
        <tr><td align="center">
          <a href="${APP_STORE_URL}" style="display:inline-block;background:#000000;border:1px solid #3A3A3C;color:#FFFFFF;text-decoration:none;border-radius:14px;padding:14px 34px;">
            <span style="font-size:11px;color:#D1D1D6;letter-spacing:0.04em;display:block;line-height:1;">Baixar na</span>
            <span style="font-size:22px;font-weight:700;color:#fff;display:block;line-height:1.2;margin-top:2px;"> App Store</span>
          </a>
        </td></tr>
      </table>

      <!-- Android / Web -->
      <div style="background:#0F1F18;border:1px solid #1F4A2E;border-radius:14px;padding:16px 18px;margin-bottom:8px;text-align:center;">
        <p style="margin:0;font-size:13px;color:#9FE0B8;line-height:1.55;">Está no Android ou no computador? Sem problema — o Lumeon continua rodando no navegador em <a href="${BASE}" style="color:#6EE7B7;text-decoration:none;font-weight:700;">lumeonapp.com</a>. É só adicionar à tela inicial.</p>
      </div>
    </td></tr>

    <!-- Footer -->
    <tr><td style="background:#08111F;padding:24px 40px;border-top:1px solid #1E2D4A;text-align:center;">
      <p style="margin:0 0 8px;font-size:11px;color:#6B7280;">Você está recebendo esse email porque tem uma conta no Lumeon.</p>
      <p style="margin:0;font-size:11px;color:#4B5563;">© 2026 Lumeon · <a href="${BASE}" style="color:#6B7280;text-decoration:none;">lumeonapp.com</a></p>
    </td></tr>

  </table>
</td></tr>
</table>
</body></html>`;
}

async function sendOne(email, name) {
  return resend.emails.send({ from: FROM, to: email, subject: SUBJECT, html: buildHtml(name) });
}

// ---- CLI ----
const args = process.argv.slice(2);
const onlyIdx = args.indexOf("--only");
const onlyEmail = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
const isAll = args.includes("--all");
const confirmed = args.includes("--confirm");
const countOnly = args.includes("--count");

const recipientWhere = { email: { contains: "@" } };

if (countOnly) {
  const total = await prisma.user.count({ where: recipientWhere });
  console.log(`Receberiam: ${total} usuários (~${Math.ceil(total * RATE_DELAY_MS / 60000)} min)`);
  await prisma.$disconnect();
  process.exit(0);
}

const retryIdx = args.indexOf("--retry-file");
const retryFile = retryIdx >= 0 ? args[retryIdx + 1] : null;

let recipients;
if (retryFile) {
  // Reenvio idempotente: só os e-mails listados no arquivo JSON (array de strings).
  const emails = JSON.parse(readFileSync(join(__dirname, "..", retryFile.replace(/^\.\//, "")), "utf8"));
  const users = await prisma.user.findMany({
    where: { email: { in: emails.map((e) => e.toLowerCase()) } },
    select: { email: true, name: true },
  });
  const nameByEmail = new Map(users.map((u) => [u.email.toLowerCase(), u.name]));
  recipients = emails.map((e) => ({ email: e.toLowerCase(), name: nameByEmail.get(e.toLowerCase()) ?? null }));
  console.log(`🔁 MODO RETRY — ${recipients.length} pendentes de ${retryFile}`);
} else if (onlyEmail) {
  recipients = [{ email: onlyEmail.toLowerCase(), name: null }];
} else if (isAll) {
  if (!confirmed) {
    console.log("❌ Disparo GERAL exige --confirm. Abortado.");
    await prisma.$disconnect();
    process.exit(1);
  }
  recipients = await prisma.user.findMany({ where: recipientWhere, select: { email: true, name: true } });
} else {
  // Default seguro: teste para o admin
  recipients = [{ email: ADMIN_TEST, name: "Lucas" }];
  console.log(`🧪 MODO TESTE — enviando só para ${ADMIN_TEST}`);
}

console.log(`\n📨 ${SUBJECT}`);
console.log(`   De: ${FROM}`);
console.log(`   Destinatários: ${recipients.length}\n`);

let sent = 0, failed = 0;
const errors = [];
for (const u of recipients) {
  try {
    const r = await sendOne(u.email, u.name);
    if (r.error) throw new Error(r.error.message || JSON.stringify(r.error));
    sent++;
    if (recipients.length <= 5) console.log(`   ✅ ${u.email} (id=${r.data?.id})`);
  } catch (e) {
    failed++;
    errors.push({ email: u.email, error: e.message });
    console.log(`   ⚠️  ${u.email}: ${e.message}`);
  }
  if (recipients.length > 1) await new Promise((res) => setTimeout(res, RATE_DELAY_MS));
}

console.log(`\n=== RESULTADO ===`);
console.log(`Enviados: ${sent} | Falhas: ${failed}`);
if (errors.length) console.log(`Erros (até 20):`, JSON.stringify(errors.slice(0, 20), null, 2));

await prisma.$disconnect();
