import { Resend } from "resend";
import { resolveLocale, type EmailLocale } from "@/lib/email";
import { buildUnsubscribeUrl } from "@/lib/email-token";

/**
 * E-mails de LIFECYCLE (funil de ativação / conversão de trial / 1º mês /
 * win-back). Diferente dos transacionais de `email.ts`, estes:
 *  - respeitam o opt-out (Settings.emailOptOut) — checado pelo cron chamador;
 *  - têm link de unsubscribe (LGPD/CAN-SPAM);
 *  - são localizados pt-BR/en/es via User.locale;
 *  - retornam o id da Resend p/ medição (EmailEvent).
 *
 * Disparados por `src/app/api/cron/trial-lifecycle/route.ts` (segmentação +
 * dedup via NotificationLog). Canal: só e-mail nesta fase (multicanal depois).
 */

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "Lumeon <suporte@lumeonapp.com>";
const BASE = process.env.NEXTAUTH_URL || "https://lumeonapp.com";
const WA_NUMBER = "5511940887781";

const URL_DASH = `${BASE}/dash`;
const URL_SETTINGS = `${BASE}/settings`;
const URL_SUB = `${BASE}/assinatura`;

function waLink(l: EmailLocale): string {
  const text = {
    "pt-BR": "Oi! Tô no trial do Lumeon e queria uma ajuda 🙏",
    en: "Hi! I'm on the Lumeon trial and could use some help 🙏",
    es: "¡Hola! Estoy en la prueba de Lumeon y quería ayuda 🙏",
  }[l];
  return `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
}

const firstNameOf = (name?: string | null) => (name?.trim().split(/\s+/)[0] || "");

const FOOTER = {
  "pt-BR": {
    reason: "Você recebe estes e-mails como parte da sua experiência no Lumeon.",
    unsub: "Cancelar estes e-mails",
  },
  en: {
    reason: "You receive these emails as part of your Lumeon experience.",
    unsub: "Unsubscribe from these emails",
  },
  es: {
    reason: "Recibes estos correos como parte de tu experiencia en Lumeon.",
    unsub: "Cancelar estos correos",
  },
};

type ShellArgs = {
  locale: EmailLocale;
  userId: string;
  preheader: string;
  badge?: string;
  heading: string; // pode conter <span> de destaque
  paragraphs: string[]; // HTML por parágrafo
  ctaText: string;
  ctaHref: string;
  note?: string; // bloco secundário opcional (ex: nudge de WhatsApp)
};

function shell(a: ShellArgs): string {
  const f = FOOTER[a.locale];
  const unsubUrl = buildUnsubscribeUrl(a.userId);
  return `<!DOCTYPE html>
<html lang="${a.locale}">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width, initial-scale=1.0"/></head>
<body style="margin:0;padding:0;background:#060912;font-family:'Inter',-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">${a.preheader}&#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847; &#847;</div>
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#060912;">
<tr><td align="center" style="padding:40px 16px;">
  <table width="560" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;width:100%;background:#0B0F1A;border-radius:20px;border:1px solid #1E2D4A;overflow:hidden;">
    <tr>
      <td style="background:linear-gradient(135deg,#13103A 0%,#0B1628 50%,#0D1F2D 100%);padding:36px 40px 30px;text-align:center;border-bottom:1px solid #1E2D4A;">
        <div style="margin-bottom:18px;"><img src="${BASE}/logo-lumeon.png" alt="Lumeon" width="128" style="height:auto;display:inline-block;"/></div>
        ${a.badge ? `<div style="display:inline-block;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.4);border-radius:100px;padding:6px 16px;margin-bottom:16px;"><span style="color:#A78BFA;font-size:11px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;">${a.badge}</span></div>` : ""}
        <h1 style="margin:0;font-size:26px;font-weight:800;color:#FFFFFF;line-height:1.25;letter-spacing:-0.02em;">${a.heading}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:32px 40px 8px;">
        ${a.paragraphs.map((p) => `<p style="margin:0 0 18px;font-size:15px;color:#B0B7C3;line-height:1.7;">${p}</p>`).join("\n        ")}
        <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:26px 0 8px;">
          <tr><td align="center">
            <a href="${a.ctaHref}" style="display:inline-block;background:linear-gradient(135deg,#7C3AED,#8B5CF6);color:#FFFFFF;text-decoration:none;font-size:15px;font-weight:700;padding:15px 44px;border-radius:12px;letter-spacing:0.01em;">${a.ctaText}</a>
          </td></tr>
        </table>
        ${a.note ? `<div style="background:#0F172A;border:1px solid #1E2D4A;border-radius:12px;padding:16px 20px;margin:20px 0 8px;"><p style="margin:0;font-size:13px;color:#8A8F98;line-height:1.6;">${a.note}</p></div>` : ""}
      </td>
    </tr>
    <tr>
      <td style="padding:20px 40px 30px;border-top:1px solid #111827;text-align:center;">
        <p style="margin:0 0 6px;font-size:12px;color:#4A5568;">${f.reason}</p>
        <p style="margin:0;font-size:12px;color:#374151;"><a href="${unsubUrl}" style="color:#6B7280;text-decoration:underline;">${f.unsub}</a> &nbsp;·&nbsp; <a href="${BASE}/" style="color:#6B7280;text-decoration:underline;">lumeonapp.com</a></p>
      </td>
    </tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

async function renderAndSend(args: {
  to: string;
  subject: string;
} & ShellArgs): Promise<string | null> {
  const { to, subject, ...shellArgs } = args;
  const res = await resend.emails.send({
    from: FROM,
    to,
    subject,
    html: shell(shellArgs),
  });
  return res.data?.id ?? null;
}

// ──────────────────────────────────────────────────────────────────
//  BLOCO A — ATIVAÇÃO NO TRIAL
// ──────────────────────────────────────────────────────────────────

/** D1 — quem ainda não voltou (dormant) ou voltou (active). */
export async function sendTrialDay1Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null; dormant: boolean },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const c = o.dormant
    ? {
        "pt-BR": {
          subject: "Falta 1 passo pra começar 👇",
          preheader: "Crie seu primeiro hábito em 60 segundos e o Lumeon já começa a trabalhar por você.",
          heading: "Seu Lumeon está esperando",
          p: [
            `${hi}você criou sua conta mas ainda não deu o primeiro passo. Tudo começa com <strong style="color:#EDEDED;">um hábito</strong> — leva menos de 60 segundos.`,
            "Escolhe um só (beber água, ler, treinar) e deixa o Lumeon te lembrar todo dia. É assim que a rotina pega.",
          ],
          cta: "Criar meu 1º hábito",
          note: `Dica: ative o lembrete no WhatsApp e você não depende mais de lembrar sozinho. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Ativar em Configurações</a>.`,
        },
        en: {
          subject: "One step left to get started 👇",
          preheader: "Create your first habit in 60 seconds and Lumeon starts working for you.",
          heading: "Your Lumeon is waiting",
          p: [
            `${hi}you created your account but haven't taken the first step yet. It all starts with <strong style="color:#EDEDED;">one habit</strong> — it takes under 60 seconds.`,
            "Pick just one (drink water, read, work out) and let Lumeon remind you every day. That's how the routine sticks.",
          ],
          cta: "Create my 1st habit",
          note: `Tip: turn on WhatsApp reminders so you don't have to remember on your own. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Enable in Settings</a>.`,
        },
        es: {
          subject: "Falta 1 paso para empezar 👇",
          preheader: "Crea tu primer hábito en 60 segundos y Lumeon empieza a trabajar por ti.",
          heading: "Tu Lumeon te está esperando",
          p: [
            `${hi}creaste tu cuenta pero aún no diste el primer paso. Todo empieza con <strong style="color:#EDEDED;">un hábito</strong> — toma menos de 60 segundos.`,
            "Elige solo uno (tomar agua, leer, entrenar) y deja que Lumeon te recuerde cada día. Así se forma la rutina.",
          ],
          cta: "Crear mi 1er hábito",
          note: `Tip: activa el recordatorio en WhatsApp y no dependes de acordarte solo. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Activar en Configuración</a>.`,
        },
      }[L]
    : {
        "pt-BR": {
          subject: "Bom começo! Bora manter a sequência 🔥",
          preheader: "Você já começou. Volta hoje e segura o ritmo — é a 1ª semana que decide.",
          heading: "Você começou bem",
          p: [
            `${hi}vimos que você já mexeu no Lumeon — show! O segredo agora é <strong style="color:#EDEDED;">voltar amanhã, e depois de novo</strong>. A 1ª semana é a que decide.`,
            "Bate o check-in de hoje e começa a construir sua sequência.",
          ],
          cta: "Continuar no Lumeon",
          note: `Quer um empurrãozinho diário? Ative o lembrete no WhatsApp. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Ativar agora</a>.`,
        },
        en: {
          subject: "Great start! Let's keep the streak 🔥",
          preheader: "You've started. Come back today and hold the rhythm — the first week decides it.",
          heading: "You're off to a good start",
          p: [
            `${hi}we saw you already used Lumeon — nice! The secret now is to <strong style="color:#EDEDED;">come back tomorrow, and again</strong>. The first week is what decides.`,
            "Check in today and start building your streak.",
          ],
          cta: "Continue in Lumeon",
          note: `Want a daily nudge? Turn on WhatsApp reminders. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Enable now</a>.`,
        },
        es: {
          subject: "¡Buen comienzo! Mantengamos la racha 🔥",
          preheader: "Ya empezaste. Vuelve hoy y mantén el ritmo — la 1ª semana es la que decide.",
          heading: "Empezaste bien",
          p: [
            `${hi}vimos que ya usaste Lumeon — ¡genial! El secreto ahora es <strong style="color:#EDEDED;">volver mañana, y otra vez</strong>. La 1ª semana es la que decide.`,
            "Haz tu check-in de hoy y empieza a construir tu racha.",
          ],
          cta: "Continuar en Lumeon",
          note: `¿Quieres un empujoncito diario? Activa el recordatorio en WhatsApp. <a href="${URL_SETTINGS}" style="color:#A78BFA;text-decoration:none;font-weight:600;">Activar ahora</a>.`,
        },
      }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: URL_DASH, note: c.note,
  });
}

/** D3 — ponto crítico (65% somem em ≤3 dias). 3 variantes. */
export async function sendTrialDay3Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null; dormant: boolean; hasChannel: boolean },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const variant = o.dormant ? "dormant" : o.hasChannel ? "streak" : "channel";
  const copy = {
    dormant: {
      "pt-BR": { subject: "Não perca o que você começou", preheader: "Seus dias de trial estão correndo — volta e retoma de onde parou.", heading: "Ainda dá tempo", p: [`${hi}faz alguns dias que você não aparece. Seu progresso continua salvo e seu trial ainda está rodando.`, "Não precisa fazer tudo — só voltar e bater <strong style=\"color:#EDEDED;\">um</strong> check-in já te recoloca no trilho."], cta: "Voltar ao Lumeon" },
      en: { subject: "Don't lose what you started", preheader: "Your trial days are ticking — come back and pick up where you left off.", heading: "There's still time", p: [`${hi}it's been a few days. Your progress is still saved and your trial is still running.`, "You don't have to do everything — just come back and log <strong style=\"color:#EDEDED;\">one</strong> check-in to get back on track."], cta: "Back to Lumeon" },
      es: { subject: "No pierdas lo que empezaste", preheader: "Tus días de prueba están corriendo — vuelve y retoma donde lo dejaste.", heading: "Todavía hay tiempo", p: [`${hi}hace unos días que no apareces. Tu progreso sigue guardado y tu prueba sigue activa.`, "No tienes que hacer todo — solo volver y marcar <strong style=\"color:#EDEDED;\">un</strong> check-in para retomar el ritmo."], cta: "Volver a Lumeon" },
    },
    channel: {
      "pt-BR": { subject: "Liga seu lembrete (e para de esquecer)", preheader: "Quem ativa o lembrete no WhatsApp tem 4× mais chance de manter o hábito.", heading: "Não conte só com a memória", p: [`${hi}o que mais separa quem mantém o hábito de quem desiste é <strong style=\"color:#EDEDED;\">ter um lembrete</strong>. Quem ativa o WhatsApp volta muito mais.`, "Leva 1 toque pra ligar — e o Lumeon te cutuca na hora certa, todo dia."], cta: "Ativar meu lembrete" },
      en: { subject: "Turn on your reminder (and stop forgetting)", preheader: "People who enable WhatsApp reminders are 4× more likely to keep the habit.", heading: "Don't rely on memory alone", p: [`${hi}what most separates people who keep the habit from those who quit is <strong style=\"color:#EDEDED;\">having a reminder</strong>. Those who turn on WhatsApp come back far more.`, "It takes 1 tap to enable — and Lumeon nudges you at the right time, every day."], cta: "Turn on my reminder" },
      es: { subject: "Activa tu recordatorio (y deja de olvidar)", preheader: "Quien activa el recordatorio en WhatsApp tiene 4× más chance de mantener el hábito.", heading: "No dependas solo de la memoria", p: [`${hi}lo que más separa a quien mantiene el hábito de quien abandona es <strong style=\"color:#EDEDED;\">tener un recordatorio</strong>. Quien activa WhatsApp vuelve mucho más.`, "Toma 1 toque activarlo — y Lumeon te recuerda en el momento justo, cada día."], cta: "Activar mi recordatorio" },
    },
    streak: {
      "pt-BR": { subject: "Você está construindo algo 💜", preheader: "Mais alguns dias seguidos e o hábito vira automático. Continua.", heading: "Continua firme", p: [`${hi}você está voltando — é exatamente isso que faz a diferença. Mais alguns dias seguidos e o hábito vira automático.`, "Mantém a sequência de hoje e veja sua streak crescer."], cta: "Manter minha sequência" },
      en: { subject: "You're building something 💜", preheader: "A few more days in a row and the habit goes automatic. Keep going.", heading: "Keep it up", p: [`${hi}you're coming back — that's exactly what makes the difference. A few more days in a row and the habit goes automatic.`, "Keep today's streak going and watch it grow."], cta: "Keep my streak" },
      es: { subject: "Estás construyendo algo 💜", preheader: "Unos días seguidos más y el hábito se vuelve automático. Sigue.", heading: "Sigue firme", p: [`${hi}estás volviendo — eso es justo lo que hace la diferencia. Unos días seguidos más y el hábito se vuelve automático.`, "Mantén la racha de hoy y mírala crecer."], cta: "Mantener mi racha" },
    },
  }[variant][L];
  const href = variant === "channel" ? URL_SETTINGS : URL_DASH;
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: copy.subject, preheader: copy.preheader, heading: copy.heading,
    paragraphs: copy.p, ctaText: copy.cta, ctaHref: href,
  });
}

/** D5 — prova de valor própria (recap personalizado). */
export async function sendTrialDay5Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null; completions: number; activeDays: number },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const did = o.completions > 0 || o.activeDays > 0;
  const c = {
    "pt-BR": {
      subject: did ? `Em 5 dias você já fez ${o.completions} check-ins` : "Ainda dá tempo de fazer valer seu trial",
      preheader: "Veja o que você construiu até aqui — e o que falta pra virar rotina.",
      heading: did ? "Olha o que você já construiu" : "Seu trial ainda tem dias",
      p: did
        ? [`${hi}em 5 dias você já completou <strong style="color:#EDEDED;">${o.completions} check-ins</strong> em <strong style="color:#EDEDED;">${o.activeDays} dias</strong> ativos. Isso é começo de rotina de verdade.`, "Faltam poucos dias de trial. Mantém o ritmo e deixa o hábito grudar de vez."]
        : [`${hi}seu trial ainda está rodando, mas você ainda não começou de verdade. Sem pressão — dá pra começar agora, em 1 minuto.`, "Escolhe 1 hábito e bate o primeiro check-in. É só isso pra sentir como funciona."],
      cta: did ? "Ver meu progresso" : "Começar agora",
    },
    en: {
      subject: did ? `In 5 days you've logged ${o.completions} check-ins` : "There's still time to make your trial count",
      preheader: "See what you've built so far — and what's left to make it a routine.",
      heading: did ? "Look what you've built" : "Your trial still has days",
      p: did
        ? [`${hi}in 5 days you've already logged <strong style="color:#EDEDED;">${o.completions} check-ins</strong> across <strong style="color:#EDEDED;">${o.activeDays} active days</strong>. That's the start of a real routine.`, "Just a few trial days left. Keep the rhythm and let the habit stick for good."]
        : [`${hi}your trial is still running, but you haven't really started yet. No pressure — you can start now, in 1 minute.`, "Pick 1 habit and log your first check-in. That's all it takes to feel how it works."],
      cta: did ? "See my progress" : "Start now",
    },
    es: {
      subject: did ? `En 5 días ya hiciste ${o.completions} check-ins` : "Aún hay tiempo de aprovechar tu prueba",
      preheader: "Mira lo que construiste hasta aquí — y lo que falta para volverlo rutina.",
      heading: did ? "Mira lo que ya construiste" : "Tu prueba aún tiene días",
      p: did
        ? [`${hi}en 5 días ya completaste <strong style="color:#EDEDED;">${o.completions} check-ins</strong> en <strong style="color:#EDEDED;">${o.activeDays} días</strong> activos. Eso es el inicio de una rutina de verdad.`, "Quedan pocos días de prueba. Mantén el ritmo y deja que el hábito se quede para siempre."]
        : [`${hi}tu prueba sigue activa, pero aún no empezaste de verdad. Sin presión — puedes empezar ahora, en 1 minuto.`, "Elige 1 hábito y marca tu primer check-in. Es todo lo que hace falta para sentir cómo funciona."],
      cta: did ? "Ver mi progreso" : "Empezar ahora",
    },
  }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: URL_DASH,
  });
}

// ──────────────────────────────────────────────────────────────────
//  BLOCO B — CONVERSÃO / FIM DO TRIAL
// ──────────────────────────────────────────────────────────────────

/** D6 (véspera) — engajado: empurra anual; pouco engajado: reduz atrito. */
export async function sendTrialDay6Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null; engaged: boolean },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const wa = waLink(L);
  const c = o.engaged
    ? {
        "pt-BR": { subject: "Seu trial acaba amanhã — quer travar o preço mais baixo?", preheader: "Antes de virar mensal, dá pra garantir o anual com ~33% de desconto.", badge: "Última chamada", heading: "Amanhã começa seu plano", p: [`${hi}você usou bem o trial — amanhã ele vira o plano mensal automaticamente.`, "Se já decidiu ficar, vale trocar pro <strong style=\"color:#EDEDED;\">anual</strong> agora e economizar ~33% por mês. Mesmo Lumeon, bem mais barato no ano."], cta: "Garantir o anual" },
        en: { subject: "Your trial ends tomorrow — want to lock the lowest price?", preheader: "Before it becomes monthly, you can grab the annual plan at ~33% off.", badge: "Last call", heading: "Your plan starts tomorrow", p: [`${hi}you made good use of the trial — tomorrow it becomes the monthly plan automatically.`, "If you've decided to stay, it's worth switching to <strong style=\"color:#EDEDED;\">annual</strong> now and saving ~33% per month. Same Lumeon, much cheaper over the year."], cta: "Get the annual plan" },
        es: { subject: "Tu prueba termina mañana — ¿quieres fijar el precio más bajo?", preheader: "Antes de volverse mensual, puedes asegurar el anual con ~33% de descuento.", badge: "Última llamada", heading: "Mañana empieza tu plan", p: [`${hi}aprovechaste bien la prueba — mañana se convierte en el plan mensual automáticamente.`, "Si ya decidiste quedarte, vale la pena cambiar al <strong style=\"color:#EDEDED;\">anual</strong> ahora y ahorrar ~33% al mes. El mismo Lumeon, mucho más barato al año."], cta: "Obtener el plan anual" },
      }[L]
    : {
        "pt-BR": { subject: "Antes do seu trial virar plano…", preheader: "Quer continuar ou tem alguma dúvida? A gente te ajuda no WhatsApp.", heading: "Seu trial acaba amanhã", p: [`${hi}amanhã seu trial vira o plano mensal. Antes disso, queria garantir que você tirou proveito.`, `Se ficou com dúvida ou travou em algo, me chama no WhatsApp que te ajudo pessoalmente: <a href="${wa}" style="color:#A78BFA;text-decoration:none;font-weight:600;">falar agora</a>.`], cta: "Continuar no Lumeon" },
        en: { subject: "Before your trial becomes a plan…", preheader: "Want to continue or have a question? We'll help you on WhatsApp.", heading: "Your trial ends tomorrow", p: [`${hi}tomorrow your trial becomes the monthly plan. Before that, I wanted to make sure you got value out of it.`, `If something got in the way, message me on WhatsApp and I'll help you personally: <a href="${wa}" style="color:#A78BFA;text-decoration:none;font-weight:600;">chat now</a>.`], cta: "Continue in Lumeon" },
        es: { subject: "Antes de que tu prueba se vuelva plan…", preheader: "¿Quieres continuar o tienes una duda? Te ayudamos por WhatsApp.", heading: "Tu prueba termina mañana", p: [`${hi}mañana tu prueba se convierte en el plan mensual. Antes, quería asegurarme de que le sacaste provecho.`, `Si te quedó alguna duda o te trabaste en algo, escríbeme por WhatsApp y te ayudo personalmente: <a href="${wa}" style="color:#A78BFA;text-decoration:none;font-weight:600;">hablar ahora</a>.`], cta: "Continuar en Lumeon" },
      }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, badge: (c as { badge?: string }).badge,
    heading: c.heading, paragraphs: c.p, ctaText: c.cta, ctaHref: o.engaged ? URL_SUB : URL_DASH,
  });
}

// ──────────────────────────────────────────────────────────────────
//  BLOCO C — PRIMEIRO MÊS PAGO (anti-churn)
// ──────────────────────────────────────────────────────────────────

/** conv +2d — reativar uso premium. */
export async function sendPaidDay2Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const c = {
    "pt-BR": { subject: "Você desbloqueou tudo — comece por aqui", preheader: "Agora é premium: IA sem limites, finanças e WhatsApp completo.", badge: "Premium ativo", heading: "Bem-vindo de vez 💜", p: [`${hi}sua assinatura está ativa e você tem tudo liberado: <strong style="color:#EDEDED;">IA sem limites</strong>, análise de finanças e notificações no WhatsApp.`, "Pra não perder o ritmo, escolhe uma coisa pra fazer hoje: registrar um gasto, planejar a semana ou bater os hábitos do dia."], cta: "Abrir meu Lumeon" },
    en: { subject: "You've unlocked everything — start here", preheader: "Now you're premium: unlimited AI, finances and full WhatsApp.", badge: "Premium active", heading: "Welcome for good 💜", p: [`${hi}your subscription is active and everything is unlocked: <strong style="color:#EDEDED;">unlimited AI</strong>, finance analysis and WhatsApp notifications.`, "To keep the rhythm, pick one thing to do today: log an expense, plan your week, or check off today's habits."], cta: "Open my Lumeon" },
    es: { subject: "Desbloqueaste todo — empieza por aquí", preheader: "Ahora eres premium: IA sin límites, finanzas y WhatsApp completo.", badge: "Premium activo", heading: "Bienvenido de lleno 💜", p: [`${hi}tu suscripción está activa y tienes todo desbloqueado: <strong style="color:#EDEDED;">IA sin límites</strong>, análisis de finanzas y notificaciones en WhatsApp.`, "Para no perder el ritmo, elige una cosa para hacer hoy: registrar un gasto, planear la semana o marcar los hábitos del día."], cta: "Abrir mi Lumeon" },
  }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, badge: c.badge, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: URL_DASH,
  });
}

/** conv +14d — metade do mês, manter no loop. */
export async function sendPaidDay14Email(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const c = {
    "pt-BR": { subject: "Metade do mês: como está sua rotina?", preheader: "Duas semanas de Lumeon. Bora dar uma olhada no seu progresso.", heading: "Já são 2 semanas com você", p: [`${hi}metade do seu primeiro mês já passou. Esse é o momento em que a rotina ou pega de vez, ou escapa.`, "Dá uma olhada no que você construiu e ajusta o que precisar — um hábito a menos pra focar, ou um a mais pra evoluir."], cta: "Ver meu progresso" },
    en: { subject: "Halfway through the month: how's your routine?", preheader: "Two weeks of Lumeon. Let's take a look at your progress.", heading: "Two weeks with you already", p: [`${hi}half of your first month is gone. This is the moment the routine either sticks for good or slips away.`, "Take a look at what you've built and adjust what you need — one fewer habit to focus, or one more to level up."], cta: "See my progress" },
    es: { subject: "Mitad del mes: ¿cómo va tu rutina?", preheader: "Dos semanas de Lumeon. Echemos un vistazo a tu progreso.", heading: "Ya son 2 semanas contigo", p: [`${hi}ya pasó la mitad de tu primer mes. Este es el momento en que la rutina se queda para siempre o se escapa.`, "Mira lo que construiste y ajusta lo que necesites — un hábito menos para enfocarte, o uno más para avanzar."], cta: "Ver mi progreso" },
  }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: URL_DASH,
  });
}

/** renov −3d — prova de valor antes de cobrar + upsell anual (só mensal). */
export async function sendRenewalPreEmail(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null; offerAnnual: boolean },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const c = {
    "pt-BR": { subject: "Seu mês com o Lumeon", preheader: o.offerAnnual ? "Antes da renovação: que tal economizar ~33% no plano anual?" : "Seu plano renova em breve — obrigado por seguir com a gente.", heading: "Seu mês com o Lumeon", p: o.offerAnnual ? [`${hi}seu plano mensal renova em alguns dias. Obrigado por construir sua rotina com a gente 💜`, "Se o Lumeon virou parte do seu dia, considere o <strong style=\"color:#EDEDED;\">anual</strong>: mesma coisa, ~33% mais barato por mês."] : [`${hi}seu plano renova em alguns dias. Obrigado por seguir construindo sua rotina com a gente 💜`, "Continua firme — sua constância é o que faz o Lumeon valer a pena."], cta: o.offerAnnual ? "Mudar pro anual e economizar" : "Ver meu progresso" },
    en: { subject: "Your month with Lumeon", preheader: o.offerAnnual ? "Before renewal: how about saving ~33% on the annual plan?" : "Your plan renews soon — thanks for staying with us.", heading: "Your month with Lumeon", p: o.offerAnnual ? [`${hi}your monthly plan renews in a few days. Thanks for building your routine with us 💜`, "If Lumeon became part of your day, consider the <strong style=\"color:#EDEDED;\">annual</strong> plan: same thing, ~33% cheaper per month."] : [`${hi}your plan renews in a few days. Thanks for keeping your routine going with us 💜`, "Keep it up — your consistency is what makes Lumeon worth it."], cta: o.offerAnnual ? "Switch to annual and save" : "See my progress" },
    es: { subject: "Tu mes con Lumeon", preheader: o.offerAnnual ? "Antes de renovar: ¿qué tal ahorrar ~33% en el plan anual?" : "Tu plan se renueva pronto — gracias por seguir con nosotros.", heading: "Tu mes con Lumeon", p: o.offerAnnual ? [`${hi}tu plan mensual se renueva en unos días. Gracias por construir tu rutina con nosotros 💜`, "Si Lumeon se volvió parte de tu día, considera el plan <strong style=\"color:#EDEDED;\">anual</strong>: lo mismo, ~33% más barato al mes."] : [`${hi}tu plan se renueva en unos días. Gracias por seguir construyendo tu rutina con nosotros 💜`, "Sigue firme — tu constancia es lo que hace que Lumeon valga la pena."], cta: o.offerAnnual ? "Cambiar al anual y ahorrar" : "Ver mi progreso" },
  }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: o.offerAnnual ? URL_SUB : URL_DASH,
  });
}

// ──────────────────────────────────────────────────────────────────
//  BLOCO D — WIN-BACK (pós-churn)
// ──────────────────────────────────────────────────────────────────

export async function sendWinbackEmail(
  to: string,
  o: { locale?: string | null; userId: string; firstName?: string | null },
): Promise<string | null> {
  const L = resolveLocale(o.locale);
  const fn = firstNameOf(o.firstName);
  const hi = fn ? `${fn}, ` : "";
  const c = {
    "pt-BR": { subject: "Sua rotina (e seus dados) te esperam", preheader: "Seu progresso continua salvo. Quando quiser voltar, é só um clique.", heading: "A porta continua aberta", p: [`${hi}seu acesso ao Lumeon foi pausado, mas <strong style="color:#EDEDED;">nada foi perdido</strong> — hábitos, streak, finanças e XP estão todos salvos.`, "Se quiser retomar de onde parou, é só reativar. A gente adoraria te ter de volta. 💜"], cta: "Reativar meu Lumeon" },
    en: { subject: "Your routine (and your data) are waiting", preheader: "Your progress is still saved. Whenever you want back, it's one click.", heading: "The door is still open", p: [`${hi}your Lumeon access was paused, but <strong style="color:#EDEDED;">nothing was lost</strong> — habits, streak, finances and XP are all saved.`, "If you want to pick up where you left off, just reactivate. We'd love to have you back. 💜"], cta: "Reactivate my Lumeon" },
    es: { subject: "Tu rutina (y tus datos) te esperan", preheader: "Tu progreso sigue guardado. Cuando quieras volver, es un clic.", heading: "La puerta sigue abierta", p: [`${hi}tu acceso a Lumeon fue pausado, pero <strong style="color:#EDEDED;">no se perdió nada</strong> — hábitos, racha, finanzas y XP están todos guardados.`, "Si quieres retomar donde lo dejaste, solo reactiva. Nos encantaría tenerte de vuelta. 💜"], cta: "Reactivar mi Lumeon" },
  }[L];
  return renderAndSend({
    to, userId: o.userId, locale: L,
    subject: c.subject, preheader: c.preheader, heading: c.heading,
    paragraphs: c.p, ctaText: c.cta, ctaHref: URL_SUB,
  });
}
