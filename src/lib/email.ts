import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_NOREPLY = "Lumeon <noreply@lumeonapp.com>";
const FROM_SUPORTE = "Lumeon <suporte@lumeonapp.com>";
const REPLY_TO_EMAIL = "suporte@lumeonapp.com";
const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";
const WA = "https://wa.me/5511940887781?text=Ol%C3%A1!%20Preciso%20de%20ajuda%20com%20o%20Lumeon%20%F0%9F%99%8F";

export async function sendWelcomeEmail(email: string) {
  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: "Bem-vindo ao Lumeon 🚀",
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Sua jornada começa agora. Acesse o Lumeon e comece a organizar sua vida com inteligência.&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#A78BFA;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">Conta criada com sucesso</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:30px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">Bem-vindo ao Lumeon<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:16px;color:#8A8F98;line-height:1.6;">Sua plataforma de produtividade com IA.<br/>Tudo que você precisa, no lugar certo.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 28px;font-size:15px;color:#B0B7C3;line-height:1.7;">Olá! Estamos felizes em ter você por aqui. O Lumeon foi criado para quem quer transformar a forma como gerencia hábitos, finanças, alimentação, tarefas e muito mais — tudo em um só lugar, com a ajuda da inteligência artificial.</p>
        <div style="border-radius:12px;overflow:hidden;border:1px solid #1E2D4A;margin-bottom:32px;">
          <img src="${BASE}/screenshots/dashboard-desktop.png" alt="Dashboard Lumeon" width="100%" style="display:block;max-width:100%;"/>
        </div>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">O que você pode fazer</p>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;">
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">🎯</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">Hábitos & Streaks</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">Rastreie hábitos diários, conquiste streaks e ganhe XP</div>
              </div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">💰</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">Finanças com IA</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">Análise inteligente dos seus gastos e metas financeiras</div>
              </div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="padding:0 6px 0 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">🍽️</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">Alimentação</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">Registre refeições por foto, texto ou código de barras</div>
              </div>
            </td>
            <td width="50%" style="padding:0 0 0 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">✅</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">Tarefas & Agenda</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">Organize seu dia com prioridades e Google Calendar integrado</div>
              </div>
            </td>
          </tr>
        </table>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">Acessar o Lumeon →</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">Precisa de ajuda?</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Estamos disponíveis para responder qualquer dúvida.<br/>Responda este email ou fale com a gente pelo WhatsApp: <a href="${WA}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a></p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">Você está recebendo este email porque criou uma conta no Lumeon.</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">Gerenciar preferências</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendTrialStartEmail(email: string, plan: string) {
  const planLabels: Record<string, string> = { monthly: "Mensal", quarterly: "Trimestral", annual: "Anual" };
  const planLabel = planLabels[plan] || "Mensal";
  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: "Seu trial de 7 dias começa agora ⚡ — Lumeon",
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">7 dias para transformar sua rotina. Explore tudo que o Lumeon tem a oferecer — sem cobrança agora.&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#0D0B2E 0%,#130B28 40%,#0B1628 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;margin-bottom:20px;">
          <div style="background:linear-gradient(135deg,rgba(139,92,246,0.2),rgba(0,229,255,0.1));border:1px solid rgba(139,92,246,0.5);border-radius:16px;padding:20px 36px;">
            <div style="font-size:64px;font-weight:900;line-height:1;color:#FFFFFF;">7</div>
            <div style="font-size:14px;font-weight:600;color:#A78BFA;letter-spacing:0.12em;text-transform:uppercase;margin-top:4px;">dias grátis</div>
          </div>
        </div>
        <h1 style="margin:0 0 12px;font-size:28px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">Seu trial começa <span style="color:#8B5CF6;">agora</span></h1>
        <p style="margin:0;font-size:15px;color:#8A8F98;line-height:1.6;">Acesso completo por 7 dias.<br/>Sem cobrança até o fim do período.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 28px;font-size:15px;color:#B0B7C3;line-height:1.7;">Você tem <strong style="color:#EDEDED;">7 dias para explorar</strong> tudo que o Lumeon pode fazer por você. Aproveite cada módulo, personalize seu dashboard e descubra como a IA pode transformar sua rotina.</p>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">Sua checklist dos 7 dias</p>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C3AED,#8B5CF6);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">1</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Configure seus hábitos</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Adicione os hábitos que quer criar ou manter. Cada check-in te dá XP e mantém sua streak.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#065F46,#10B981);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">2</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Registre sua primeira refeição</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Tire uma foto ou descreva o que comeu. A IA estima as macros automaticamente.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C2D12,#F97316);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">3</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Ative as notificações no WhatsApp</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Receba lembretes inteligentes diretamente no WhatsApp. Em Configurações → Notificações.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#831843,#EC4899);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">4</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Personalize seu dashboard</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Arraste e solte os widgets para montar o painel perfeito para o seu dia a dia.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#0E7490,#00E5FF);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">5</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Explore a análise de finanças com IA</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Registre transações manualmente e receba insights gerados por IA sobre seus gastos.</div></td>
          </tr></table>
        </div>
        <div style="border-radius:12px;overflow:hidden;border:1px solid #1E2D4A;margin-bottom:28px;">
          <img src="${BASE}/screenshots/dashboard-desktop.png" alt="Dashboard Lumeon" width="100%" style="display:block;max-width:100%;"/>
        </div>
        <div style="background:linear-gradient(135deg,rgba(234,179,8,0.08),rgba(234,179,8,0.03));border:1px solid rgba(234,179,8,0.25);border-radius:12px;padding:20px 24px;margin-bottom:20px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#FCD34D;">⚠️ Open Finance não disponível no trial</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">A conexão com o seu banco via Open Finance está disponível apenas nos planos pagos. Você pode analisar suas finanças adicionando transações manualmente durante o trial.</p>
        </div>
        <p style="margin:16px 0 14px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">Assine agora e libere tudo</p>
        <a href="${BASE}/assinatura?plan=monthly" style="display:block;background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;"><div style="font-size:14px;font-weight:700;color:#EDEDED;">Mensal</div><div style="font-size:12px;color:#8A8F98;margin-top:2px;">Flexibilidade total, cancele quando quiser</div></td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#EDEDED;">R$&nbsp;29,90<span style="font-size:12px;font-weight:500;color:#8A8F98;">/mês</span></div></td>
          </tr></table>
        </a>
        <a href="${BASE}/assinatura?plan=quarterly" style="display:block;background:linear-gradient(135deg,rgba(139,92,246,0.1),rgba(139,92,246,0.04));border:1px solid rgba(139,92,246,0.4);border-radius:12px;padding:16px 20px;margin-bottom:10px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;">
              <div style="display:inline-block;background:rgba(139,92,246,0.2);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:2px 10px;margin-bottom:6px;"><span style="font-size:10px;font-weight:700;color:#A78BFA;letter-spacing:0.08em;text-transform:uppercase;">Mais popular</span></div>
              <div style="font-size:14px;font-weight:700;color:#EDEDED;">Trimestral</div>
              <div style="font-size:12px;color:#8A8F98;margin-top:2px;">R$&nbsp;74,90 a cada 3 meses · economize 17%</div>
            </td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#A78BFA;">R$&nbsp;24,90<span style="font-size:12px;font-weight:500;color:#8A8F98;">/mês</span></div></td>
          </tr></table>
        </a>
        <a href="${BASE}/assinatura?plan=annual" style="display:block;background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;"><div style="font-size:14px;font-weight:700;color:#EDEDED;">Anual</div><div style="font-size:12px;color:#8A8F98;margin-top:2px;">R$&nbsp;238,80/ano · economize 33%</div></td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#EDEDED;">R$&nbsp;19,90<span style="font-size:12px;font-weight:500;color:#8A8F98;">/mês</span></div></td>
          </tr></table>
        </a>
        <div style="background:linear-gradient(135deg,rgba(139,92,246,0.08),rgba(0,229,255,0.04));border:1px solid rgba(139,92,246,0.3);border-radius:12px;padding:20px 24px;margin-bottom:32px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#A78BFA;">⚡ O que acontece após os 7 dias?</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Ao final do trial, sua assinatura ${planLabel} é ativada automaticamente. Você pode fazer upgrade para trimestral ou anual a qualquer momento em <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configurações → Assinatura</a>.</p>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">Começar agora →</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">Dúvidas durante o trial?</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Nossa equipe está pronta para ajudar você a aproveitar ao máximo esses 7 dias.<br/>Responda este email ou fale com a gente pelo WhatsApp: <a href="${WA}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a></p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">Você está recebendo este email porque iniciou um trial no Lumeon.</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">Gerenciar preferências</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendTrialConvertedEmail(email: string, plan: string) {
  const planLabels: Record<string, string> = { monthly: "Mensal", quarterly: "Trimestral", annual: "Anual" };
  const planPrices: Record<string, string> = { monthly: "R$ 29,90/mês", quarterly: "R$ 74,90 a cada 3 meses", annual: "R$ 238,80/ano" };
  const planLabel = planLabels[plan] || "Mensal";
  const planPrice = planPrices[plan] || "R$ 29,90/mês";
  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: "Sua assinatura foi confirmada 🎉 — Lumeon",
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Bem-vindo de vez ao Lumeon. Sua assinatura ${planLabel} está ativa e todos os recursos premium liberados.&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#0D2E1F 0%,#0B1628 50%,#13103A 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#34D399;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">Pagamento confirmado</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:30px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">Você é Premium<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:16px;color:#8A8F98;line-height:1.6;">Sua assinatura ${planLabel} foi ativada.<br/>Todos os recursos liberados.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 24px;font-size:15px;color:#B0B7C3;line-height:1.7;">Obrigado por continuar conosco depois do trial. Seu pagamento de <strong style="color:#EDEDED;">${planPrice}</strong> foi processado com sucesso e sua conta agora tem acesso completo ao Lumeon.</p>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">O que está liberado agora</p>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#065F46,#10B981);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">🏦</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">Open Finance liberado</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Conecte sua conta bancária via Pluggy e tenha análise automática dos seus gastos.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C3AED,#8B5CF6);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">🤖</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">IA sem limites</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Análises de finanças, planos de refeição e treinos gerados sob demanda.</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#831843,#EC4899);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">💬</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">WhatsApp completo</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">Notificações inteligentes e comandos por voz/texto direto pelo WhatsApp.</div></td>
          </tr></table>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">Acessar o Lumeon →</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">Gerenciar assinatura</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Você pode atualizar dados de pagamento, fazer upgrade ou cancelar a qualquer momento em <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configurações → Assinatura</a>. Dúvidas? <a href="${WA}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Fale conosco no WhatsApp</a>.</p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">Você está recebendo este email porque sua assinatura no Lumeon foi confirmada.</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">Gerenciar preferências</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendCancellationEmail(email: string, expiresAt: Date | null, plan: string) {
  const planLabels: Record<string, string> = { monthly: "Mensal", quarterly: "Trimestral", annual: "Anual" };
  const planLabel = planLabels[plan] || "Mensal";
  const dateLabel = expiresAt
    ? new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "long", year: "numeric" }).format(expiresAt)
    : "o fim do período atual";
  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: "Cancelamento confirmado — Lumeon",
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Recebemos seu pedido de cancelamento. Seu acesso continua até ${dateLabel}.&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#1E1B2E 0%,#0B1628 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(148,163,184,0.12);border:1px solid rgba(148,163,184,0.3);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#94A3B8;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">Cancelamento recebido</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:28px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">Vamos sentir sua falta<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:15px;color:#8A8F98;line-height:1.6;">Acesso ao plano ${planLabel} continua ativo até<br/><strong style="color:#EDEDED;">${dateLabel}</strong>.</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 24px;font-size:15px;color:#B0B7C3;line-height:1.7;">Confirmamos o cancelamento da renovação automática da sua assinatura. Você continua com acesso completo aos recursos premium até <strong style="color:#EDEDED;">${dateLabel}</strong> — depois disso, sua conta migra para o plano gratuito.</p>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">O que acontece depois</p>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:28px;">
          <p style="margin:0 0 12px;font-size:13px;color:#B0B7C3;line-height:1.7;">✓ Seu histórico, hábitos, finanças e configurações ficam <strong style="color:#EDEDED;">preservados</strong>.</p>
          <p style="margin:0 0 12px;font-size:13px;color:#B0B7C3;line-height:1.7;">✓ Open Finance e notificações via WhatsApp ficam <strong style="color:#EDEDED;">indisponíveis</strong> após o vencimento.</p>
          <p style="margin:0;font-size:13px;color:#B0B7C3;line-height:1.7;">✓ Você pode reativar a qualquer momento sem perder nada.</p>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/assinatura" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">Reativar assinatura</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">Algo deu errado?</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Se você cancelou por engano ou está com algum problema, responda este email ou fale com a gente pelo WhatsApp: <a href="${WA}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a>. Adoraríamos entender o que podemos melhorar.</p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">Você está recebendo este email porque cancelou a renovação da sua assinatura no Lumeon.</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">Gerenciar preferências</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendPasswordResetEmail(email: string, token: string) {
  const resetUrl = `${process.env.NEXTAUTH_URL}/reset-password?token=${token}`;

  await resend.emails.send({
    from: FROM_NOREPLY,
    reply_to: REPLY_TO_EMAIL,
    to: email,
    subject: "Redefinir sua senha — Lumeon",
    html: `
      <div style="font-family: 'Inter', -apple-system, sans-serif; max-width: 480px; margin: 0 auto; padding: 40px 24px; background: #0B0F1A; color: #EDEDED; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 32px;">
          <h1 style="font-size: 28px; font-weight: 700; margin: 0; background: linear-gradient(135deg, #8B5CF6, #00E5FF); -webkit-background-clip: text; -webkit-text-fill-color: transparent;">Lumeon</h1>
        </div>

        <h2 style="font-size: 20px; font-weight: 600; color: #EDEDED; margin: 0 0 12px;">Redefinir senha</h2>
        <p style="font-size: 14px; color: #8A8F98; line-height: 1.6; margin: 0 0 24px;">
          Recebemos um pedido para redefinir a senha da sua conta. Clique no botão abaixo para criar uma nova senha.
        </p>

        <div style="text-align: center; margin: 32px 0;">
          <a href="${resetUrl}" style="display: inline-block; padding: 14px 32px; background: linear-gradient(135deg, #8B5CF6, #7C3AED); color: white; text-decoration: none; border-radius: 12px; font-weight: 600; font-size: 15px;">
            Redefinir minha senha
          </a>
        </div>

        <p style="font-size: 13px; color: #8A8F98; line-height: 1.6;">
          Este link expira em <strong style="color: #EDEDED;">1 hora</strong>. Se você não solicitou essa alteração, ignore este email.
        </p>

        <hr style="border: none; border-top: 1px solid #1E293B; margin: 32px 0;" />

        <p style="font-size: 12px; color: #4A4F58; text-align: center; margin: 0;">
          Se o botão não funcionar, copie e cole este link no seu navegador:<br/>
          <a href="${resetUrl}" style="color: #8B5CF6; word-break: break-all;">${resetUrl}</a>
        </p>
      </div>
    `,
  });
}
