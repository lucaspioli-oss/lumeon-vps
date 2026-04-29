import { Resend } from "resend";
import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Carrega .env manualmente
const envPath = join(__dirname, "../.env");
readFileSync(envPath, "utf8").split("\n").forEach(line => {
  const [k, ...v] = line.split("=");
  if (k && !k.startsWith("#") && v.length) process.env[k.trim()] = v.join("=").trim().replace(/^["']|["']$/g, "");
});

const resend = new Resend(process.env.RESEND_API_KEY);
const BASE = "https://lumeonapp.com";
const WA = "https://wa.me/5511940887781?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20o%20Lumeon%20%F0%9F%99%8F";
const WA_PHONE = "+55 (11) 94088-7781";

const users = [
  { name: "Rafael", email: "rafael.seslaw@gmail.com" },
  { name: "Lucas", email: "lucasdiosousa@gmail.com" },
  { name: "Bruno", email: "eng.bmonteiro@gmail.com" },
  { name: "Henrique", email: "tarricone.henrique@gmail.com" },
  { name: "Emanoel", email: "emanoeljorge01@gmail.com" },
  { name: "Gabriel", email: "gabrielbarbosa18@gmail.com" },
  { name: "Marco", email: "marcoajpioli@gmail.com" },
];

const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Identificamos uma inconsistência técnica que afetou o acesso da sua conta. Seu acesso está funcionando normalmente agora.&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.35);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#FCA5A5;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">Aviso importante</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:28px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">Pedimos desculpas pelo transtorno<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:15px;color:#8A8F98;line-height:1.6;">Identificamos e corrigimos uma instabilidade<br/>que afetou o acesso à sua conta.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 24px;font-size:15px;color:#B0B7C3;line-height:1.7;">Olá! Identificamos uma inconsistência técnica em nossa plataforma que impediu alguns usuários em período de trial de acessarem o app normalmente — sendo redirecionados indevidamente para a página de assinatura.</p>

        <div style="background:linear-gradient(135deg,rgba(139,92,246,0.08),rgba(0,229,255,0.03));border:1px solid rgba(139,92,246,0.3);border-radius:12px;padding:20px 24px;margin-bottom:24px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#A78BFA;">✅ Problema identificado e corrigido</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">O problema foi corrigido e <strong style="color:#EDEDED;">seu acesso está funcionando normalmente agora.</strong> Seu trial continua ativo e o período afetado será devidamente considerado.</p>
        </div>

        <p style="margin:0 0 24px;font-size:15px;color:#B0B7C3;line-height:1.7;">Lamentamos qualquer inconveniente causado. Nossa equipe trabalha para garantir que isso não se repita. Você já pode acessar o Lumeon normalmente pelo botão abaixo.</p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">Acessar o Lumeon →</a>
          </td></tr>
        </table>

        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>

        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">Precisando de ajuda?</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Se ainda tiver qualquer dificuldade de acesso, nossa equipe está pronta para te ajudar imediatamente.<br/>Responda este email ou fale com a gente pelo WhatsApp: <a href="${WA}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">${WA_PHONE}</a></p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">Você está recebendo este email porque sua conta foi afetada pela instabilidade.</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">Gerenciar preferências</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body></html>`;

for (const user of users) {
  try {
    const r = await resend.emails.send({
      from: "Lumeon <noreply@lumeonapp.com>",
      reply_to: "suporte@lumeonapp.com",
      to: user.email,
      subject: "Pedimos desculpas — instabilidade corrigida no Lumeon",
      html,
    });
    console.log(`✅ ${user.name} <${user.email}> — ID: ${r.data?.id ?? r.error?.message}`);
  } catch (e) {
    console.log(`❌ ${user.name} <${user.email}> — ERRO: ${e.message}`);
  }
  await new Promise(r => setTimeout(r, 400));
}
