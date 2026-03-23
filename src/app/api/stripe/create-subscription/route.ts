import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const plan = body.plan as PlanInterval;
    const email = body.email as string | undefined;

    if (!plan || !PRICE_IDS[plan]) {
      return NextResponse.json({ error: "Plano inválido" }, { status: 400 });
    }

    // Check if user is logged in
    const session = await auth();
    const userId = session?.user?.id;

    let customerId: string | undefined;

    if (userId) {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { email: true, stripeCustomerId: true, planStatus: true },
      });

      if (user?.planStatus === "active" || user?.planStatus === "trialing") {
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
    } else if (email) {
      // Not logged in — create customer from email
      const customer = await stripe.customers.create({ email });
      customerId = customer.id;
    } else {
      return NextResponse.json({ error: "Email obrigatório" }, { status: 400 });
    }

    const subscription = await stripe.subscriptions.create({
      customer: customerId!,
      items: [{ price: PRICE_IDS[plan] }],
      payment_behavior: "default_incomplete",
      payment_settings: {
        save_default_payment_method: "on_subscription",
      },
      metadata: { ...(userId ? { userId } : {}), plan },
      expand: ["latest_invoice.confirmation_secret"],
    });

    const invoice = subscription.latest_invoice as any;
    const confirmationSecret = invoice?.confirmation_secret?.client_secret as string | undefined;

    if (!confirmationSecret) {
      return NextResponse.json({ error: "Falha ao criar assinatura" }, { status: 500 });
    }

    return NextResponse.json({
      clientSecret: confirmationSecret,
      subscriptionId: subscription.id,
    });
  } catch (error: any) {
    console.error("Create subscription error:", error);
    return NextResponse.json(
      { error: error?.message || "Falha ao criar assinatura" },
      { status: 500 },
    );
  }
}
