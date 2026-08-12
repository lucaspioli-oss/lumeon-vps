import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const FROM_NOREPLY = "Lumeon <noreply@lumeonapp.com>";
const FROM_SUPORTE = "Lumeon <suporte@lumeonapp.com>";
const REPLY_TO_EMAIL = "suporte@lumeonapp.com";
const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";

// ── i18n dos emails transacionais do funil (welcome / trial / converted) ──
// pt-BR é o default; en/es vêm do User.locale gravado a partir das LPs /en e /es.
export type EmailLocale = "pt-BR" | "en" | "es";
export function resolveLocale(locale?: string | null): EmailLocale {
  return locale === "en" || locale === "es" ? locale : "pt-BR";
}

// Mensagem pré-preenchida do WhatsApp por idioma.
const WA_NUMBER = "5511940887781";
const WA_TEXT: Record<EmailLocale, string> = {
  "pt-BR": "Olá! Preciso de ajuda com o Lumeon 🙏",
  en: "Hi! I need help with Lumeon 🙏",
  es: "¡Hola! Necesito ayuda con Lumeon 🙏",
};
const waLink = (l: EmailLocale) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(WA_TEXT[l])}`;

export const PLAN_LABELS: Record<EmailLocale, Record<string, string>> = {
  "pt-BR": { monthly: "Mensal", quarterly: "Trimestral", annual: "Anual" },
  en: { monthly: "Monthly", quarterly: "Quarterly", annual: "Annual" },
  es: { monthly: "Mensual", quarterly: "Trimestral", annual: "Anual" },
};

export async function sendWelcomeEmail(email: string, locale?: string | null) {
  const L = resolveLocale(locale);
  const wa = waLink(L);
  const c = {
    "pt-BR": {
      subject: "Bem-vindo ao Lumeon 🚀",
      preheader: "Sua jornada começa agora. Acesse o Lumeon e comece a organizar sua vida com inteligência.",
      badge: "Conta criada com sucesso",
      h1: "Bem-vindo ao Lumeon",
      sub: "Sua plataforma de produtividade com IA.<br/>Tudo que você precisa, no lugar certo.",
      intro: "Olá! Estamos felizes em ter você por aqui. O Lumeon foi criado para quem quer transformar a forma como gerencia hábitos, finanças, alimentação, tarefas e muito mais — tudo em um só lugar, com a ajuda da inteligência artificial.",
      featuresLabel: "O que você pode fazer",
      f1t: "Hábitos & Streaks", f1d: "Rastreie hábitos diários, conquiste streaks e ganhe XP",
      f2t: "Finanças com IA", f2d: "Análise inteligente dos seus gastos e metas financeiras",
      f3t: "Alimentação", f3d: "Registre refeições por foto, texto ou código de barras",
      f4t: "Tarefas & Agenda", f4d: "Organize seu dia com prioridades e Google Calendar integrado",
      cta: "Acessar o Lumeon →",
      helpTitle: "Precisa de ajuda?",
      helpBody: "Estamos disponíveis para responder qualquer dúvida.<br/>Responda este email ou fale com a gente pelo WhatsApp:",
      footerReason: "Você está recebendo este email porque criou uma conta no Lumeon.",
      footerManage: "Gerenciar preferências",
    },
    en: {
      subject: "Welcome to Lumeon 🚀",
      preheader: "Your journey starts now. Open Lumeon and start organizing your life with intelligence.",
      badge: "Account created successfully",
      h1: "Welcome to Lumeon",
      sub: "Your AI-powered productivity platform.<br/>Everything you need, in the right place.",
      intro: "Hi! We're glad to have you here. Lumeon was built for anyone who wants to transform the way they manage habits, finances, meals, tasks and much more — all in one place, with the help of artificial intelligence.",
      featuresLabel: "What you can do",
      f1t: "Habits & Streaks", f1d: "Track daily habits, build streaks and earn XP",
      f2t: "AI Finances", f2d: "Smart analysis of your spending and financial goals",
      f3t: "Meals", f3d: "Log meals by photo, text or barcode",
      f4t: "Tasks & Calendar", f4d: "Organize your day with priorities and Google Calendar integration",
      cta: "Open Lumeon →",
      helpTitle: "Need help?",
      helpBody: "We're here to answer any questions.<br/>Reply to this email or message us on WhatsApp:",
      footerReason: "You're receiving this email because you created a Lumeon account.",
      footerManage: "Manage preferences",
    },
    es: {
      subject: "Bienvenido a Lumeon 🚀",
      preheader: "Tu camino empieza ahora. Entra a Lumeon y empieza a organizar tu vida con inteligencia.",
      badge: "Cuenta creada con éxito",
      h1: "Bienvenido a Lumeon",
      sub: "Tu plataforma de productividad con IA.<br/>Todo lo que necesitas, en el lugar correcto.",
      intro: "¡Hola! Nos alegra tenerte aquí. Lumeon fue creado para quien quiere transformar la forma en que gestiona hábitos, finanzas, comidas, tareas y mucho más — todo en un solo lugar, con la ayuda de la inteligencia artificial.",
      featuresLabel: "Lo que puedes hacer",
      f1t: "Hábitos y rachas", f1d: "Registra hábitos diarios, consigue rachas y gana XP",
      f2t: "Finanzas con IA", f2d: "Análisis inteligente de tus gastos y metas financieras",
      f3t: "Comidas", f3d: "Registra comidas por foto, texto o código de barras",
      f4t: "Tareas y agenda", f4d: "Organiza tu día con prioridades y Google Calendar integrado",
      cta: "Entrar a Lumeon →",
      helpTitle: "¿Necesitas ayuda?",
      helpBody: "Estamos disponibles para responder cualquier duda.<br/>Responde este correo o escríbenos por WhatsApp:",
      footerReason: "Estás recibiendo este correo porque creaste una cuenta en Lumeon.",
      footerManage: "Gestionar preferencias",
    },
  }[L];

  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: c.subject,
    html: `<!DOCTYPE html>
<html lang="${L}">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">${c.preheader}&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#A78BFA;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">${c.badge}</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:30px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">${c.h1}<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:16px;color:#8A8F98;line-height:1.6;">${c.sub}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 28px;font-size:15px;color:#B0B7C3;line-height:1.7;">${c.intro}</p>
        <div style="border-radius:12px;overflow:hidden;border:1px solid #1E2D4A;margin-bottom:32px;">
          <img src="${BASE}/screenshots/dashboard-desktop.png" alt="Dashboard Lumeon" width="100%" style="display:block;max-width:100%;"/>
        </div>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">${c.featuresLabel}</p>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:28px;">
          <tr>
            <td width="50%" style="padding:0 6px 12px 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">🎯</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">${c.f1t}</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f1d}</div>
              </div>
            </td>
            <td width="50%" style="padding:0 0 12px 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">💰</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">${c.f2t}</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f2d}</div>
              </div>
            </td>
          </tr>
          <tr>
            <td width="50%" style="padding:0 6px 0 0;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">🍽️</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">${c.f3t}</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f3d}</div>
              </div>
            </td>
            <td width="50%" style="padding:0 0 0 6px;vertical-align:top;">
              <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px;">
                <div style="font-size:20px;margin-bottom:8px;">✅</div>
                <div style="font-size:13px;font-weight:700;color:#EDEDED;margin-bottom:4px;">${c.f4t}</div>
                <div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f4d}</div>
              </div>
            </td>
          </tr>
        </table>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:28px;margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">${c.cta}</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">${c.helpTitle}</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${c.helpBody} <a href="${wa}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a></p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">${c.footerReason}</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">${c.footerManage}</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendTrialStartEmail(email: string, plan: string, locale?: string | null) {
  const L = resolveLocale(locale);
  const wa = waLink(L);
  const planLabel = PLAN_LABELS[L][plan] || PLAN_LABELS[L].monthly;
  // Preços por moeda: pt-BR em BRL; en/es em USD (LP internacional cobra em USD).
  const prices = {
    "pt-BR": {
      per: "/mês",
      monthly: { big: "R$&nbsp;29,90", desc: "Flexibilidade total, cancele quando quiser" },
      quarterly: { big: "R$&nbsp;24,90", desc: "R$&nbsp;74,90 a cada 3 meses · economize 17%" },
      annual: { big: "R$&nbsp;19,90", desc: "R$&nbsp;238,80/ano · economize 33%" },
    },
    en: {
      per: "/mo",
      monthly: { big: "$5.99", desc: "Full flexibility, cancel anytime" },
      quarterly: { big: "$4.99", desc: "$14.99 every 3 months · save 17%" },
      annual: { big: "$3.99", desc: "$47.99/year · save 33%" },
    },
    es: {
      per: "/mes",
      monthly: { big: "$5.99", desc: "Flexibilidad total, cancela cuando quieras" },
      quarterly: { big: "$4.99", desc: "$14.99 cada 3 meses · ahorra 17%" },
      annual: { big: "$3.99", desc: "$47.99/año · ahorra 33%" },
    },
  }[L];
  const c = {
    "pt-BR": {
      subject: "Seu trial de 7 dias começa agora ⚡ — Lumeon",
      preheader: "7 dias para transformar sua rotina. Explore tudo que o Lumeon tem a oferecer — sem cobrança agora.",
      daysFree: "dias grátis",
      h1: 'Seu trial começa <span style="color:#8B5CF6;">agora</span>',
      sub: "Acesso completo por 7 dias.<br/>Sem cobrança até o fim do período.",
      intro: 'Você tem <strong style="color:#EDEDED;">7 dias para explorar</strong> tudo que o Lumeon pode fazer por você. Aproveite cada módulo, personalize seu dashboard e descubra como a IA pode transformar sua rotina.',
      checklistLabel: "Sua checklist dos 7 dias",
      s1t: "Configure seus hábitos", s1d: "Adicione os hábitos que quer criar ou manter. Cada check-in te dá XP e mantém sua streak.",
      s2t: "Registre sua primeira refeição", s2d: "Tire uma foto ou descreva o que comeu. A IA estima as macros automaticamente.",
      s3t: "Ative as notificações no WhatsApp", s3d: "Receba lembretes inteligentes diretamente no WhatsApp. Em Configurações → Notificações.",
      s4t: "Personalize seu dashboard", s4d: "Arraste e solte os widgets para montar o painel perfeito para o seu dia a dia.",
      s5t: "Explore a análise de finanças com IA", s5d: "Registre transações manualmente e receba insights gerados por IA sobre seus gastos.",
      ofTitle: "⚠️ Open Finance não disponível no trial",
      ofBody: "A conexão com o seu banco via Open Finance está disponível apenas nos planos pagos. Você pode analisar suas finanças adicionando transações manualmente durante o trial.",
      plansLabel: "Assine agora e libere tudo",
      popular: "Mais popular",
      afterTitle: "⚡ O que acontece após os 7 dias?",
      afterBody: `Ao final do trial, sua assinatura ${planLabel} é ativada automaticamente. Você pode fazer upgrade para trimestral ou anual a qualquer momento em <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configurações → Assinatura</a>.`,
      cta: "Começar agora →",
      doubtsTitle: "Dúvidas durante o trial?",
      doubtsBody: "Nossa equipe está pronta para ajudar você a aproveitar ao máximo esses 7 dias.<br/>Responda este email ou fale com a gente pelo WhatsApp:",
      footerReason: "Você está recebendo este email porque iniciou um trial no Lumeon.",
      footerManage: "Gerenciar preferências",
    },
    en: {
      subject: "Your 7-day trial starts now ⚡ — Lumeon",
      preheader: "7 days to transform your routine. Explore everything Lumeon has to offer — no charge now.",
      daysFree: "days free",
      h1: 'Your trial starts <span style="color:#8B5CF6;">now</span>',
      sub: "Full access for 7 days.<br/>No charge until the period ends.",
      intro: 'You have <strong style="color:#EDEDED;">7 days to explore</strong> everything Lumeon can do for you. Make the most of each module, customize your dashboard and discover how AI can transform your routine.',
      checklistLabel: "Your 7-day checklist",
      s1t: "Set up your habits", s1d: "Add the habits you want to build or keep. Each check-in earns you XP and keeps your streak alive.",
      s2t: "Log your first meal", s2d: "Take a photo or describe what you ate. AI estimates the macros automatically.",
      s3t: "Turn on WhatsApp notifications", s3d: "Get smart reminders right on WhatsApp. In Settings → Notifications.",
      s4t: "Customize your dashboard", s4d: "Drag and drop the widgets to build the perfect panel for your day.",
      s5t: "Explore AI finance analysis", s5d: "Add transactions manually and get AI-generated insights about your spending.",
      ofTitle: "⚠️ Open Finance not available during the trial",
      ofBody: "Connecting your bank via Open Finance is available on paid plans only. You can still analyze your finances by adding transactions manually during the trial.",
      plansLabel: "Subscribe now and unlock everything",
      popular: "Most popular",
      afterTitle: "⚡ What happens after the 7 days?",
      afterBody: `When the trial ends, your ${planLabel} subscription activates automatically. You can upgrade to quarterly or annual anytime in <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Settings → Subscription</a>.`,
      cta: "Get started now →",
      doubtsTitle: "Questions during your trial?",
      doubtsBody: "Our team is ready to help you make the most of these 7 days.<br/>Reply to this email or message us on WhatsApp:",
      footerReason: "You're receiving this email because you started a Lumeon trial.",
      footerManage: "Manage preferences",
    },
    es: {
      subject: "Tu prueba de 7 días empieza ahora ⚡ — Lumeon",
      preheader: "7 días para transformar tu rutina. Explora todo lo que Lumeon tiene para ofrecer — sin cargos ahora.",
      daysFree: "días gratis",
      h1: 'Tu prueba empieza <span style="color:#8B5CF6;">ahora</span>',
      sub: "Acceso completo por 7 días.<br/>Sin cargos hasta que termine el período.",
      intro: 'Tienes <strong style="color:#EDEDED;">7 días para explorar</strong> todo lo que Lumeon puede hacer por ti. Aprovecha cada módulo, personaliza tu panel y descubre cómo la IA puede transformar tu rutina.',
      checklistLabel: "Tu checklist de 7 días",
      s1t: "Configura tus hábitos", s1d: "Agrega los hábitos que quieres crear o mantener. Cada check-in te da XP y mantiene tu racha.",
      s2t: "Registra tu primera comida", s2d: "Toma una foto o describe lo que comiste. La IA estima los macros automáticamente.",
      s3t: "Activa las notificaciones en WhatsApp", s3d: "Recibe recordatorios inteligentes directamente en WhatsApp. En Configuración → Notificaciones.",
      s4t: "Personaliza tu panel", s4d: "Arrastra y suelta los widgets para armar el panel perfecto para tu día a día.",
      s5t: "Explora el análisis de finanzas con IA", s5d: "Registra transacciones manualmente y recibe insights generados por IA sobre tus gastos.",
      ofTitle: "⚠️ Open Finance no disponible en la prueba",
      ofBody: "La conexión con tu banco vía Open Finance está disponible solo en los planes pagos. Puedes analizar tus finanzas agregando transacciones manualmente durante la prueba.",
      plansLabel: "Suscríbete ahora y desbloquea todo",
      popular: "Más popular",
      afterTitle: "⚡ ¿Qué pasa después de los 7 días?",
      afterBody: `Al terminar la prueba, tu suscripción ${planLabel} se activa automáticamente. Puedes mejorar a trimestral o anual cuando quieras en <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configuración → Suscripción</a>.`,
      cta: "Empezar ahora →",
      doubtsTitle: "¿Dudas durante la prueba?",
      doubtsBody: "Nuestro equipo está listo para ayudarte a aprovechar al máximo estos 7 días.<br/>Responde este correo o escríbenos por WhatsApp:",
      footerReason: "Estás recibiendo este correo porque iniciaste una prueba en Lumeon.",
      footerManage: "Gestionar preferencias",
    },
  }[L];

  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: c.subject,
    html: `<!DOCTYPE html>
<html lang="${L}">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">${c.preheader}&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#0D0B2E 0%,#130B28 40%,#0B1628 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;margin-bottom:20px;">
          <div style="background:linear-gradient(135deg,rgba(139,92,246,0.2),rgba(0,229,255,0.1));border:1px solid rgba(139,92,246,0.5);border-radius:16px;padding:20px 36px;">
            <div style="font-size:64px;font-weight:900;line-height:1;color:#FFFFFF;">7</div>
            <div style="font-size:14px;font-weight:600;color:#A78BFA;letter-spacing:0.12em;text-transform:uppercase;margin-top:4px;">${c.daysFree}</div>
          </div>
        </div>
        <h1 style="margin:0 0 12px;font-size:28px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">${c.h1}</h1>
        <p style="margin:0;font-size:15px;color:#8A8F98;line-height:1.6;">${c.sub}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 28px;font-size:15px;color:#B0B7C3;line-height:1.7;">${c.intro}</p>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">${c.checklistLabel}</p>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C3AED,#8B5CF6);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">1</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.s1t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.s1d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#065F46,#10B981);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">2</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.s2t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.s2d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C2D12,#F97316);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">3</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.s3t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.s3d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#831843,#EC4899);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">4</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.s4t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.s4d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#0E7490,#00E5FF);border-radius:8px;text-align:center;line-height:24px;font-size:13px;font-weight:700;color:#fff;">5</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.s5t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.s5d}</div></td>
          </tr></table>
        </div>
        <div style="border-radius:12px;overflow:hidden;border:1px solid #1E2D4A;margin-bottom:28px;">
          <img src="${BASE}/screenshots/dashboard-desktop.png" alt="Dashboard Lumeon" width="100%" style="display:block;max-width:100%;"/>
        </div>
        <div style="background:linear-gradient(135deg,rgba(234,179,8,0.08),rgba(234,179,8,0.03));border:1px solid rgba(234,179,8,0.25);border-radius:12px;padding:20px 24px;margin-bottom:20px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#FCD34D;">${c.ofTitle}</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${c.ofBody}</p>
        </div>
        <p style="margin:16px 0 14px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">${c.plansLabel}</p>
        <a href="${BASE}/assinatura?plan=monthly" style="display:block;background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;"><div style="font-size:14px;font-weight:700;color:#EDEDED;">${PLAN_LABELS[L].monthly}</div><div style="font-size:12px;color:#8A8F98;margin-top:2px;">${prices.monthly.desc}</div></td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#EDEDED;">${prices.monthly.big}<span style="font-size:12px;font-weight:500;color:#8A8F98;">${prices.per}</span></div></td>
          </tr></table>
        </a>
        <a href="${BASE}/assinatura?plan=quarterly" style="display:block;background:linear-gradient(135deg,rgba(139,92,246,0.1),rgba(139,92,246,0.04));border:1px solid rgba(139,92,246,0.4);border-radius:12px;padding:16px 20px;margin-bottom:10px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;">
              <div style="display:inline-block;background:rgba(139,92,246,0.2);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:2px 10px;margin-bottom:6px;"><span style="font-size:10px;font-weight:700;color:#A78BFA;letter-spacing:0.08em;text-transform:uppercase;">${c.popular}</span></div>
              <div style="font-size:14px;font-weight:700;color:#EDEDED;">${PLAN_LABELS[L].quarterly}</div>
              <div style="font-size:12px;color:#8A8F98;margin-top:2px;">${prices.quarterly.desc}</div>
            </td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#A78BFA;">${prices.quarterly.big}<span style="font-size:12px;font-weight:500;color:#8A8F98;">${prices.per}</span></div></td>
          </tr></table>
        </a>
        <a href="${BASE}/assinatura?plan=annual" style="display:block;background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;text-decoration:none;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="vertical-align:middle;"><div style="font-size:14px;font-weight:700;color:#EDEDED;">${PLAN_LABELS[L].annual}</div><div style="font-size:12px;color:#8A8F98;margin-top:2px;">${prices.annual.desc}</div></td>
            <td style="vertical-align:middle;text-align:right;"><div style="font-size:18px;font-weight:800;color:#EDEDED;">${prices.annual.big}<span style="font-size:12px;font-weight:500;color:#8A8F98;">${prices.per}</span></div></td>
          </tr></table>
        </a>
        <div style="background:linear-gradient(135deg,rgba(139,92,246,0.08),rgba(0,229,255,0.04));border:1px solid rgba(139,92,246,0.3);border-radius:12px;padding:20px 24px;margin-bottom:32px;">
          <p style="margin:0 0 6px;font-size:13px;font-weight:700;color:#A78BFA;">${c.afterTitle}</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${c.afterBody}</p>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">${c.cta}</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">${c.doubtsTitle}</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${c.doubtsBody} <a href="${wa}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a></p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">${c.footerReason}</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">${c.footerManage}</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`,
  });
}

export async function sendTrialConvertedEmail(email: string, plan: string, locale?: string | null) {
  const L = resolveLocale(locale);
  const wa = waLink(L);
  const planLabel = PLAN_LABELS[L][plan] || PLAN_LABELS[L].monthly;
  const planPrices = {
    "pt-BR": { monthly: "R$ 29,90/mês", quarterly: "R$ 74,90 a cada 3 meses", annual: "R$ 238,80/ano" },
    en: { monthly: "$5.99/mo", quarterly: "$14.99 every 3 months", annual: "$47.99/year" },
    es: { monthly: "$5.99/mes", quarterly: "$14.99 cada 3 meses", annual: "$47.99/año" },
  }[L];
  const planPrice = planPrices[plan as keyof typeof planPrices] || planPrices.monthly;
  const c = {
    "pt-BR": {
      subject: "Sua assinatura foi confirmada 🎉 — Lumeon",
      preheader: `Bem-vindo de vez ao Lumeon. Sua assinatura ${planLabel} está ativa e todos os recursos premium liberados.`,
      badge: "Pagamento confirmado",
      h1: "Você é Premium",
      sub: `Sua assinatura ${planLabel} foi ativada.<br/>Todos os recursos liberados.`,
      intro: `Obrigado por continuar conosco depois do trial. Seu pagamento de <strong style="color:#EDEDED;">${planPrice}</strong> foi processado com sucesso e sua conta agora tem acesso completo ao Lumeon.`,
      unlockedLabel: "O que está liberado agora",
      f1t: "Open Finance liberado", f1d: "Conecte sua conta bancária via Pluggy e tenha análise automática dos seus gastos.",
      f2t: "IA sem limites", f2d: "Análises de finanças, planos de refeição e treinos gerados sob demanda.",
      f3t: "WhatsApp completo", f3d: "Notificações inteligentes e comandos por voz/texto direto pelo WhatsApp.",
      cta: "Acessar o Lumeon →",
      manageTitle: "Gerenciar assinatura",
      manageBody: `Você pode atualizar dados de pagamento, fazer upgrade ou cancelar a qualquer momento em <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configurações → Assinatura</a>. Dúvidas? <a href="${wa}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Fale conosco no WhatsApp</a>.`,
      footerReason: "Você está recebendo este email porque sua assinatura no Lumeon foi confirmada.",
      footerManage: "Gerenciar preferências",
    },
    en: {
      subject: "Your subscription is confirmed 🎉 — Lumeon",
      preheader: `Welcome to Lumeon for good. Your ${planLabel} subscription is active and all premium features are unlocked.`,
      badge: "Payment confirmed",
      h1: "You're Premium",
      sub: `Your ${planLabel} subscription is active.<br/>All features unlocked.`,
      intro: `Thanks for staying with us after the trial. Your payment of <strong style="color:#EDEDED;">${planPrice}</strong> was processed successfully and your account now has full access to Lumeon.`,
      unlockedLabel: "What's unlocked now",
      f1t: "Open Finance unlocked", f1d: "Connect your bank account and get automatic analysis of your spending.",
      f2t: "Unlimited AI", f2d: "Finance analysis, meal plans and workouts generated on demand.",
      f3t: "Full WhatsApp", f3d: "Smart notifications and voice/text commands right on WhatsApp.",
      cta: "Open Lumeon →",
      manageTitle: "Manage subscription",
      manageBody: `You can update payment details, upgrade or cancel anytime in <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Settings → Subscription</a>. Questions? <a href="${wa}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Message us on WhatsApp</a>.`,
      footerReason: "You're receiving this email because your Lumeon subscription was confirmed.",
      footerManage: "Manage preferences",
    },
    es: {
      subject: "Tu suscripción está confirmada 🎉 — Lumeon",
      preheader: `Bienvenido de lleno a Lumeon. Tu suscripción ${planLabel} está activa y todas las funciones premium desbloqueadas.`,
      badge: "Pago confirmado",
      h1: "Eres Premium",
      sub: `Tu suscripción ${planLabel} está activa.<br/>Todas las funciones desbloqueadas.`,
      intro: `Gracias por seguir con nosotros después de la prueba. Tu pago de <strong style="color:#EDEDED;">${planPrice}</strong> se procesó con éxito y tu cuenta ahora tiene acceso completo a Lumeon.`,
      unlockedLabel: "Lo que está desbloqueado ahora",
      f1t: "Open Finance desbloqueado", f1d: "Conecta tu cuenta bancaria y obtén análisis automático de tus gastos.",
      f2t: "IA sin límites", f2d: "Análisis de finanzas, planes de comida y entrenamientos generados a demanda.",
      f3t: "WhatsApp completo", f3d: "Notificaciones inteligentes y comandos por voz/texto directo por WhatsApp.",
      cta: "Entrar a Lumeon →",
      manageTitle: "Gestionar suscripción",
      manageBody: `Puedes actualizar tus datos de pago, mejorar o cancelar cuando quieras en <a href="${BASE}/assinatura" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Configuración → Suscripción</a>. ¿Dudas? <a href="${wa}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">Escríbenos por WhatsApp</a>.`,
      footerReason: "Estás recibiendo este correo porque tu suscripción en Lumeon fue confirmada.",
      footerManage: "Gestionar preferencias",
    },
  }[L];

  await resend.emails.send({
    from: FROM_SUPORTE,
    to: email,
    subject: c.subject,
    html: `<!DOCTYPE html>
<html lang="${L}">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">${c.preheader}&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#0D2E1F 0%,#0B1628 50%,#13103A 100%);padding:40px 40px 36px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:24px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="140" style="height:auto;display:inline-block;"/></div>
        <div style="display:inline-block;background:rgba(16,185,129,0.15);border:1px solid rgba(16,185,129,0.4);border-radius:100px;padding:6px 18px;margin-bottom:20px;">
          <span style="color:#34D399;font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">${c.badge}</span>
        </div>
        <h1 style="margin:0 0 12px;font-size:30px;font-weight:800;color:#FFFFFF;line-height:1.2;letter-spacing:-0.02em;">${c.h1}<span style="color:#8B5CF6;">.</span></h1>
        <p style="margin:0;font-size:16px;color:#8A8F98;line-height:1.6;">${c.sub}</p>
      </td>
    </tr>
    <tr>
      <td style="padding:36px 40px 0;">
        <p style="margin:0 0 24px;font-size:15px;color:#B0B7C3;line-height:1.7;">${c.intro}</p>
        <p style="margin:0 0 16px;font-size:13px;font-weight:700;color:#8B5CF6;letter-spacing:0.1em;text-transform:uppercase;">${c.unlockedLabel}</p>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#065F46,#10B981);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">🏦</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.f1t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f1d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:10px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#7C3AED,#8B5CF6);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">🤖</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.f2t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f2d}</div></td>
          </tr></table>
        </div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin-bottom:28px;">
          <table width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
            <td width="32" style="vertical-align:top;padding-top:2px;"><div style="width:24px;height:24px;background:linear-gradient(135deg,#831843,#EC4899);border-radius:8px;text-align:center;line-height:24px;font-size:13px;">💬</div></td>
            <td style="padding-left:12px;vertical-align:top;"><div style="font-size:14px;font-weight:700;color:#EDEDED;margin-bottom:3px;">${c.f3t}</div><div style="font-size:12px;color:#8A8F98;line-height:1.5;">${c.f3d}</div></td>
          </tr></table>
        </div>
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:32px;">
          <tr><td align="center">
            <a href="${BASE}/login" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:16px 48px;border-radius:12px;letter-spacing:0.01em;">${c.cta}</a>
          </td></tr>
        </table>
        <div style="border-top:1px solid #1E293B;margin-bottom:28px;"></div>
        <div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:20px 24px;margin-bottom:36px;">
          <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#EDEDED;">${c.manageTitle}</p>
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${c.manageBody}</p>
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:24px 40px 32px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 8px;font-size:12px;color:#4A5568;">${c.footerReason}</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${BASE}/settings" style="color:#6B7280;text-decoration:underline;">${c.footerManage}</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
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
          <p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">Se você cancelou por engano ou está com algum problema, responda este email ou fale com a gente pelo WhatsApp: <a href="${waLink("pt-BR")}" style="color:#8B5CF6;text-decoration:none;font-weight:600;">+55 (11) 94088-7781</a>. Adoraríamos entender o que podemos melhorar.</p>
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
