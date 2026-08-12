import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, getPriceId, PlanInterval, Currency } from "@/lib/stripe";
import { detectCountry } from "@/lib/geo";
import { getEffectivePlan } from "@/lib/plan/effective-plan";

const VALID_LOCALES = ["pt-BR", "en", "es"] as const;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const plan = body.plan as PlanInterval;
    const withTrial = body.trial === true && plan === "monthly";

    if (!plan || !PRICE_IDS[plan]) {
      return NextResponse.json({ error: "Invalid plan" }, { status: 400 });
    }

    // Check if user is logged in (optional — LP works without login)
    const session = await auth();
    const userId = session?.user?.id;

    let customerId: string | undefined;
    let customerEmail: string | undefined;
    let userLocale: string | null = null;

    if (userId) {
      // Logged in — reuse or create Stripe customer
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          email: true, stripeCustomerId: true, stripeSubId: true, locale: true,
          plan: true, planStatus: true, planExpiresAt: true,
          iapPlan: true, iapPlanStatus: true, iapPlanExpiresAt: true, iapGracePeriodExpiresAt: true, iapEnvironment: true,
        },
      });
      userLocale = user?.locale || null;

      // Bloqueia apenas quem já tem assinatura REAL ativa (Stripe ou IAP) — evita
      // cobrança duplicada. Não bloqueia:
      //  - trialing (precisa poder converter trial → pago);
      //  - acesso de cortesia, ativo ou expirado (não tem sub nem IAP).
      // Antes a checagem era só planStatus === "active", o que travava a cortesia
      // expirada: planStatus continua "active" com planExpiresAt no passado, então
      // o usuário batia em "Você já tem um plano ativo" e não conseguia assinar.
      if (user) {
        const effective = getEffectivePlan(user);
        const hasRealSubscription = !!user.stripeSubId || !!user.iapPlanStatus;
        if (effective.status === "active" && hasRealSubscription) {
          return NextResponse.json({ error: "Você já tem um plano ativo" }, { status: 409 });
        }
      }

      if (user?.stripeCustomerId) {
        customerId = user.stripeCustomerId;
      } else if (user) {
        const customer = await stripe.customers.create({
          email: user.email,
          metadata: { userId },
        });
        customerId = customer.id;
        await prisma.user.update({
          where: { id: userId },
          data: { stripeCustomerId: customerId },
        });
      }
    }

    const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || undefined;
    const clientUa = request.headers.get("user-agent") || undefined;

    // País do visitante decide a moeda: Brasil (ou desconhecido) paga na tabela BRL
    // nativa; resto do mundo usa a tabela USD + Adaptive Pricing converte pra moeda
    // local no checkout. Antes era BRL fixo — um tcheco caiu aqui e assinou R$29,90
    // num checkout em português (verificado 1 jul 2026).
    let country: string | null = null;
    try {
      country = await detectCountry(request.headers);
    } catch {}
    const currency: Currency = !country || country === "BR" ? "brl" : "usd";
    const priceId = getPriceId(plan, currency) || PRICE_IDS[plan];

    // Idioma do checkout: locale do usuário quando conhecido; senão pt-BR pro
    // mercado nacional e "auto" (idioma do browser) pro internacional.
    const locale = (VALID_LOCALES as readonly string[]).includes(userLocale || "")
      ? (userLocale as (typeof VALID_LOCALES)[number])
      : currency === "brl"
        ? ("pt-BR" as const)
        : ("auto" as const);

    const checkoutSession = await stripe.checkout.sessions.create({
      ...(customerId ? { customer: customerId } : {}),
      ...(customerEmail ? { customer_email: customerEmail } : {}),
      ...(userId ? { client_reference_id: userId } : {}),
      mode: "subscription",
      line_items: [{ price: priceId, quantity: 1 }],
      // Adaptive Pricing explícito (o toggle do dashboard não estava sendo aplicado).
      ...(currency !== "brl" ? { adaptive_pricing: { enabled: true } } : {}),
      success_url: userId
        ? `${process.env.NEXTAUTH_URL}/assinatura?checkout=success`
        : `${process.env.NEXTAUTH_URL}/bem-vindo?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXTAUTH_URL}/assinatura`,
      metadata: {
        ...(userId ? { userId } : {}),
        plan,
        currency,
        ...(clientIp ? { client_ip: clientIp } : {}),
        ...(clientUa ? { client_ua: clientUa.slice(0, 500) } : {}),
      },
      subscription_data: {
        metadata: { ...(userId ? { userId } : {}), plan, currency },
        ...(withTrial ? { trial_period_days: 7 } : {}),
      },
      allow_promotion_codes: true,
      locale,
      // CPF/CNPJ removido do checkout (1 jul 2026, decisão do dono): o campo
      // obrigatório adicionava fricção. O webhook segue aceitando tax_id quando
      // presente (validate-tax-id.ts), mas nada é coletado aqui.
      // Atualiza nome no Customer existente quando o checkout for de usuário logado
      ...(customerId ? { customer_update: { name: "auto" } } : {}),
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
  }
}
