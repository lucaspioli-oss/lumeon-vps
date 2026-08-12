import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { stripe, getPriceId, isCurrency, PlanInterval, Currency } from "@/lib/stripe";
import { prisma } from "@/lib/db";
import { detectCountry } from "@/lib/geo";

const VALID_PLANS: PlanInterval[] = ["monthly", "quarterly", "annual"];
const VALID_LOCALES = ["pt-BR", "en", "es"] as const;

/**
 * Resolve um Stripe Customer reusável para um email.
 * Evita duplicar Customers quando o mesmo email passa pelo checkout múltiplas vezes
 * (volta na LP, double-click, abas paralelas, abandono → retorno).
 *
 * Ordem de resolução:
 *   1. DB: User com stripeCustomerId já vinculado.
 *   2. Stripe: Customer existente com esse email (User sem vínculo OU User ainda não criado).
 *   3. Cria explicitamente com idempotencyKey (evita race em requests concorrentes,
 *      válido por 24h no Stripe — janela suficiente pra cobrir cliques duplicados).
 */
async function resolveCustomerId(email: string): Promise<string | null> {
  try {
    const dbUser = await prisma.user.findUnique({
      where: { email },
      select: { stripeCustomerId: true },
    });

    if (dbUser?.stripeCustomerId) return dbUser.stripeCustomerId;

    const found = await stripe.customers.list({ email, limit: 1 });
    let customerId: string | null = null;

    if (found.data.length > 0) {
      customerId = found.data[0].id;
    } else {
      const idempotencyKey = `lumeon-customer-${createHash("sha256").update(email).digest("hex").slice(0, 32)}`;
      const created = await stripe.customers.create(
        { email, metadata: { source: "embedded_checkout" } },
        { idempotencyKey },
      );
      customerId = created.id;
    }

    // Vincula ao User no DB se já existir (não cria User aqui — quem cria é o webhook)
    if (dbUser && customerId) {
      await prisma.user
        .update({ where: { email }, data: { stripeCustomerId: customerId } })
        .catch((err) => console.error("[lp12-embedded] Failed to link stripeCustomerId to User:", err));
    }

    return customerId;
  } catch (err) {
    console.error("[lp12-embedded] resolveCustomerId failed:", err);
    return null;
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const plan = body.plan as PlanInterval;
    const email = typeof body.email === "string" && body.email.includes("@") ? body.email.toLowerCase().trim() : undefined;
    const withTrial = body.trial === true && plan === "monthly";
    // Trial estendido: só o valor 30 é aceito (links especiais tipo /30dias); padrão 7.
    const trialDays = body.trialDays === 30 ? 30 : 7;
    // Moeda do checkout: usd para LPs internacionais (/en, /es), brl como padrão.
    let currency: Currency = isCurrency(body.currency) ? body.currency : "brl";
    // Visitante no Brasil paga sempre no preço BRL nativo (com CPF/CNPJ e NF). O
    // Adaptive Pricing da Stripe não converte pro mercado doméstico da conta, então
    // um brasileiro que cai numa LP internacional (/en, /es) cairia em USD — aqui
    // forçamos BRL pra ele ver e pagar em reais. Demais países seguem como vieram
    // (USD + Adaptive Pricing converte na moeda local deles no checkout).
    if (currency !== "brl") {
      try {
        if ((await detectCountry(request.headers)) === "BR") currency = "brl";
      } catch {}
    }
    // Idioma da LP de origem — usado para o onboarding/app saírem traduzidos.
    const locale = typeof body.locale === "string" && (VALID_LOCALES as readonly string[]).includes(body.locale)
      ? body.locale
      : "pt-BR";
    const utms = (body.utms && typeof body.utms === "object") ? body.utms as Record<string, string> : {};
    const lpSessionId = typeof body.lpSessionId === "string" ? body.lpSessionId.slice(0, 64) : undefined;
    const lpPage = typeof body.lpPage === "string" ? body.lpPage.slice(0, 32) : (typeof body.page === "string" ? body.page.slice(0, 32) : undefined);
    const fbp = typeof body.fbp === "string" ? body.fbp.slice(0, 128) : undefined;
    const fbc = typeof body.fbc === "string" ? body.fbc.slice(0, 128) : undefined;

    const priceId = getPriceId(plan, currency);
    if (!plan || !VALID_PLANS.includes(plan) || !priceId) {
      console.warn("[lp12-embedded] Invalid plan/currency received:", plan, currency);
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    // Bloqueia duplicata: se o email já tem assinatura ativa/trial no banco, não cria novo checkout
    if (email) {
      const existing = await prisma.user.findUnique({
        where: { email },
        select: { planStatus: true },
      });
      if (existing?.planStatus === "active" || existing?.planStatus === "trialing") {
        console.warn(`[lp12-embedded] Duplicate checkout blocked for email: ${email} (status: ${existing.planStatus})`);
        return NextResponse.json({ error: "already_subscribed" }, { status: 409 });
      }
    }

    console.log("[lp12-embedded] Creating embedded checkout session, plan:", plan, withTrial ? `with ${trialDays}-day trial` : "", email ? `email: ${email}` : "");

    // Captura IP e User Agent do navegador do usuario para CAPI
    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || null;
    const clientUa = request.headers.get("user-agent") || null;

    const metadata: Record<string, string> = {
      plan,
      currency,
      locale,
      ...(utms.source ? { utm_source: String(utms.source).slice(0, 64) } : {}),
      ...(utms.medium ? { utm_medium: String(utms.medium).slice(0, 64) } : {}),
      ...(utms.campaign ? { utm_campaign: String(utms.campaign).slice(0, 128) } : {}),
      ...(utms.content ? { utm_content: String(utms.content).slice(0, 64) } : {}),
      ...(utms.term ? { utm_term: String(utms.term).slice(0, 64) } : {}),
      ...(lpSessionId ? { lp_session_id: lpSessionId } : {}),
      ...(lpPage ? { lp_page: lpPage } : {}),
      ...(fbp ? { fb_fbp: fbp } : {}),
      ...(fbc ? { fb_fbc: fbc } : {}),
      ...(clientIp ? { client_ip: clientIp } : {}),
      ...(clientUa ? { client_ua: clientUa.slice(0, 500) } : {}),
      ...(withTrial ? { trial_days: String(trialDays) } : {}),
    };

    const hosted = body.hosted === true;

    // "Voltar" do checkout hosted deve retornar à LP de origem (/, /en, /es, /en3, /es3, /2,
    // /welcome-*), não sempre para "/". Usa lpPath do body ou, na falta, o pathname do Referer
    // (same-origin). Valida para um único segmento simples — evita open-redirect e paths estranhos.
    const cancelPathRaw =
      (typeof body.lpPath === "string" && body.lpPath) ||
      (() => {
        try { return new URL(request.headers.get("referer") || "").pathname; } catch { return ""; }
      })();
    const cancelPath = /^\/[A-Za-z0-9_-]{0,40}$/.test(cancelPathRaw) ? cancelPathRaw : "/";

    // Resolve Customer existente (DB → Stripe → cria) para evitar duplicatas no Stripe
    const customerId = email ? await resolveCustomerId(email) : null;

    const checkoutSession = await stripe.checkout.sessions.create({
      ui_mode: hosted ? "hosted" : "embedded",
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      // Idioma do checkout acompanha a LP de origem (não o browser): /es → espanhol,
      // /en → inglês, / → português. Sem isso a Stripe usa o idioma do navegador,
      // quebrando a consistência do funil (anúncio ES → LP ES → checkout aleatório).
      locale: locale as (typeof VALID_LOCALES)[number],
      // Adaptive Pricing por sessão: converte o preço USD pra moeda local do
      // comprador (EUR, NOK, MXN…). Explícito na API porque o toggle do dashboard
      // não estava sendo aplicado (0/8 sessões converteram — verificado 1 jul 2026).
      ...(currency !== "brl" ? { adaptive_pricing: { enabled: true } } : {}),
      ...(hosted
        ? {
            success_url: `${process.env.NEXTAUTH_URL}/bem-vindo?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${process.env.NEXTAUTH_URL}${cancelPath}`,
          }
        : {
            return_url: `${process.env.NEXTAUTH_URL}/bem-vindo?session_id={CHECKOUT_SESSION_ID}`,
          }),
      metadata,
      subscription_data: {
        metadata: { plan, currency, locale },
        ...(withTrial ? { trial_period_days: trialDays } : {}),
      },
      ...(customerId
        ? { customer: customerId, customer_update: { name: "auto", address: "auto" } }
        : email
          ? { customer_email: email }
          : {}),
      // CPF/CNPJ removido do checkout (1 jul 2026, decisão do dono): o campo
      // obrigatório adicionava fricção na conversão. O webhook continua aceitando
      // tax_id quando presente (validate-tax-id.ts), mas nada é coletado aqui.
    });

    // CAPI: InitiateCheckout server-side (dedup com pixel via event_id)
    // Busca nome e telefone do usuario se email disponivel (enriquece match quality)
    let userName: string | null = null;
    let userPhone: string | null = null;
    if (email) {
      const existingUser = await prisma.user.findUnique({
        where: { email },
        select: { name: true },
      }).catch(() => null);
      if (existingUser?.name) userName = existingUser.name;
      // Busca telefone WhatsApp se usuario existe
      if (existingUser) {
        const settings = await prisma.settings.findFirst({
          where: { user: { email }, whatsappVerified: true },
          select: { whatsappPhone: true },
        }).catch(() => null);
        if (settings?.whatsappPhone) userPhone = settings.whatsappPhone;
      }
    }
    import("@/lib/fb-capi").then(async ({ sendFbCapiInitiateCheckout }) => {
      // Valor/moeda reais do preço selecionado (base BRL ou USD), p/ o evento reportar
      // a moeda correta — alinhado ao InitiateCheckout client-side das LPs.
      let icValue: number | undefined;
      let icCurrency: string = currency;
      try {
        const price = await stripe.prices.retrieve(priceId);
        if (price.unit_amount != null) icValue = price.unit_amount / 100;
        if (price.currency) icCurrency = price.currency;
      } catch {}
      sendFbCapiInitiateCheckout({
        email: email || null,
        name: userName,
        phone: userPhone,
        fbp: typeof body.fbp === "string" ? body.fbp : null,
        fbc: typeof body.fbc === "string" ? body.fbc : null,
        clientIp: clientIp,
        clientUa: clientUa,
        plan,
        sessionId: checkoutSession.id,
        sourceUrl: `${process.env.NEXTAUTH_URL}/${lpPage || "welcome"}`,
        value: icValue,
        currency: icCurrency,
      }).catch(() => {});
    });

    if (hosted) {
      if (!checkoutSession.url) {
        console.error("[lp12-embedded] Stripe returned hosted session without url");
        return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
      }
      console.log("[lp12-embedded] Hosted session created:", checkoutSession.id);
      return NextResponse.json({ url: checkoutSession.url, sessionId: checkoutSession.id });
    }

    if (!checkoutSession.client_secret) {
      console.error("[lp12-embedded] Stripe returned session without client_secret");
      return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
    }

    console.log("[lp12-embedded] Session created:", checkoutSession.id);
    return NextResponse.json({ clientSecret: checkoutSession.client_secret });
  } catch (error) {
    console.error("[lp12-embedded] Stripe embedded checkout error:", error);
    return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
  }
}
