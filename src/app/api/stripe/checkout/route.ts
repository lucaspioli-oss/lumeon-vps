import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";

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

    if (userId) {
      // Logged in — reuse or create Stripe customer
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, stripeCustomerId: true, planStatus: true },
      });

      if (user?.planStatus === "active") {
        return NextResponse.json({ error: "Você já tem um plano ativo" }, { status: 409 });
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

    const checkoutSession = await stripe.checkout.sessions.create({
      ...(customerId ? { customer: customerId } : {}),
      ...(customerEmail ? { customer_email: customerEmail } : {}),
      ...(userId ? { client_reference_id: userId } : {}),
      mode: "subscription",
      line_items: [{ price: PRICE_IDS[plan], quantity: 1 }],
      success_url: userId
        ? `${process.env.NEXTAUTH_URL}/assinatura?checkout=success`
        : `${process.env.NEXTAUTH_URL}/bem-vindo?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.NEXTAUTH_URL}/assinatura`,
      metadata: {
        ...(userId ? { userId } : {}),
        plan,
        ...(clientIp ? { client_ip: clientIp } : {}),
        ...(clientUa ? { client_ua: clientUa.slice(0, 500) } : {}),
      },
      subscription_data: {
        metadata: { ...(userId ? { userId } : {}), plan },
        ...(withTrial ? { trial_period_days: 7 } : {}),
      },
      allow_promotion_codes: true,
      locale: "pt-BR",
      // CPF/CNPJ obrigatório (campo fixo na tela) — necessário para emissão de NFS-e.
      // Validação de algoritmo é feita no webhook em src/lib/validate-tax-id.ts.
      custom_fields: [
        {
          key: "cpf_cnpj",
          label: { type: "custom", custom: "CPF ou CNPJ (sem pontos)" },
          type: "text",
          text: { minimum_length: 11, maximum_length: 18 },
          optional: false,
        },
      ],
      // Atualiza nome no Customer existente quando o checkout for de usuário logado
      ...(customerId ? { customer_update: { name: "auto" } } : {}),
    });

    return NextResponse.json({ url: checkoutSession.url });
  } catch (error) {
    console.error("Stripe checkout error:", error);
    return NextResponse.json({ error: "Failed to create checkout" }, { status: 500 });
  }
}
