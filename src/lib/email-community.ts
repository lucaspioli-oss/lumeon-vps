/**
 * Email do lançamento da feature de Comunidade.
 * Usa Resend (já configurado em src/lib/email.ts).
 */

import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM = "Lumeon <noreply@lumeonapp.com>";
const REPLY_TO = "suporte@lumeonapp.com";
const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";
const WHATSAPP_URL =
  process.env.NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL ||
  "https://chat.whatsapp.com/H0zV5Ivw0S1HShqYqXlU26";

export async function sendCommunityLaunchEmail(email: string, name: string | null) {
  const greeting = name ? `Olá, ${name}!` : "Olá!";
  await resend.emails.send({
    from: FROM,
    to: email,
    replyTo: REPLY_TO,
    subject: "🌐 A Comunidade Lumeon está no ar — encontre sua Comunidade",
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">8 Comunidades. Ranks exclusivos. Pessoas que querem evoluir junto com você.&#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(139,92,246,0.18);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#A78BFA;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;">✨ Nova feature</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:32px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">A Comunidade chegou<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:16px;color:#8A8F98;line-height:1.6;">Encontre sua Comunidade. Compartilhe.<br/>Suba ranks. Receba títulos exclusivos.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 28px;font-size:15px;color:#B0B7C3;line-height:1.7;">${greeting} O Lumeon agora tem <strong style="color:#FFFFFF;">8 Comunidades oficiais</strong>: cada uma é um espaço de troca e crescimento focado em um objetivo de vida. E você pode propor subcomunidades próprias quando quiser.</p>

        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">As 8 Comunidades</p>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🏋️</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Físico</div><div style="font-size:11px;color:#8A8F98;">Treino, hipertrofia, performance</div></div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">💰</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Dinheiro</div><div style="font-size:11px;color:#8A8F98;">Investimentos, FIRE, renda extra</div></div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🧠</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Disciplina</div><div style="font-size:11px;color:#8A8F98;">Hábitos, foco, anti-procrastinação</div></div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🥗</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Saúde &amp; Nutrição</div><div style="font-size:11px;color:#8A8F98;">Alimentação, dieta, biohacking</div></div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🎯</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Produtividade</div><div style="font-size:11px;color:#8A8F98;">Deep work, sistemas, GTD</div></div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">📚</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Aprendizado</div><div style="font-size:11px;color:#8A8F98;">Estudos, idiomas, skills</div></div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🧘</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Mente &amp; Bem-estar</div><div style="font-size:11px;color:#8A8F98;">Meditação, sono, journaling</div></div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;"><div style="font-size:24px;margin-bottom:6px;">🚀</div><div style="font-size:13px;font-weight:700;color:#EDEDED;">Empreendedorismo</div><div style="font-size:11px;color:#8A8F98;">Side projects, negócios</div></div>
            </td>
          </tr>
        </table>

        <div style="background:linear-gradient(135deg,rgba(139,92,246,0.15),rgba(255,46,159,0.1));border:1px solid rgba(139,92,246,0.3);border-radius:14px;padding:20px;margin-bottom:32px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#FBBF24;letter-spacing:0.06em;text-transform:uppercase;">🏆 Sistema de ranks</p>
          <p style="margin:0;font-size:14px;color:#B0B7C3;line-height:1.6;">Cada Comunidade tem 5 ranks com nomes exclusivos. Receba <strong style="color:#FFFFFF;">likes</strong> e <strong style="color:#FFFFFF;">endossos</strong> pra subir. Rank 5 vem com animação holográfica e títulos especiais quando merecidos.</p>
        </div>

        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr>
            <td align="center">
              <a href="${BASE}/comunidade" style="display:inline-block;background:linear-gradient(135deg,#8B5CF6,#FF2E9F);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;box-shadow:0 0 20px rgba(139,92,246,0.4);">Conhecer as Comunidades →</a>
            </td>
          </tr>
        </table>

        <div style="background:#0F1F18;border:1px solid #1F4A2E;border-radius:14px;padding:20px;margin-bottom:32px;text-align:center;">
          <div style="font-size:24px;margin-bottom:8px;">💬</div>
          <p style="margin:0 0 12px;font-size:14px;color:#86EFAC;font-weight:600;">Grupo oficial no WhatsApp</p>
          <p style="margin:0 0 16px;font-size:13px;color:#86EFAC;opacity:0.85;">Conversa em tempo real, suporte direto e bastidores das próximas features.</p>
          <a href="${WHATSAPP_URL}" style="display:inline-block;background:#10B981;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;padding:10px 22px;border-radius:10px;">Entrar no grupo</a>
        </div>

        <p style="margin:0 0 28px;font-size:13px;color:#6B7280;line-height:1.6;text-align:center;">Qualquer dúvida, responde esse email — chega direto no nosso suporte.</p>
      </td>
    </tr>
    <tr>
      <td style="background:#08111F;padding:24px 40px;border-top:1px solid #1E2D4A;text-align:center;">
        <p style="margin:0 0 8px;font-size:11px;color:#6B7280;">Você está recebendo esse email porque tem uma conta no Lumeon.</p>
        <p style="margin:0;font-size:11px;color:#4B5563;">© 2026 Lumeon · <a href="${BASE}" style="color:#6B7280;text-decoration:none;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body></html>`,
  });
}
