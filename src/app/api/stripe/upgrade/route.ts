import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PLAN_DAYS, PlanInterval } from "@/lib/stripe";

// POST — upgrade imediato (de trial ou de plano ativo)
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { plan } = await request.json();
  if (!["monthly", "quarterly", "annual"].includes(plan)) {
    return NextResponse.json({ error: "Plano inválido" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { plan: true, planStatus: true, stripeSubId: true },
  });

  if (!user?.stripeSubId) {
    // Sem sub no Stripe — redireciona para novo checkout
    return NextResponse.json({ checkout: true });
  }

  const isTrialing = user.planStatus === "trialing";
  const isActive = user.planStatus === "active";

  if (!isTrialing && !isActive) {
    return NextResponse.json({ error: "Assinatura não elegível para upgrade" }, { status: 400 });
  }

  if (isActive && user.plan === plan) {
    return NextResponse.json({ error: "Você já está neste plano" }, { status: 400 });
  }

  const sub = await stripe.subscriptions.retrieve(user.stripeSubId);
  const currentItemId = sub.items.data[0]?.id;

  if (!currentItemId) {
    return NextResponse.json({ error: "Item da assinatura não encontrado" }, { status: 400 });
  }

  const newPriceId = PRICE_IDS[plan as PlanInterval];

  if (isTrialing) {
    // Trial: só troca o preço da assinatura, SEM encerrar o trial agora.
    // O trial corre até o fim natural → Stripe cobra o novo plano → webhook atualiza o DB.
    await stripe.subscriptions.update(user.stripeSubId, {
      items: [{ id: currentItemId, price: newPriceId }],
      proration_behavior: "none",
    });

    // Salva apenas o novo plano — planStatus continua "trialing" até o pagamento confirmar
    await prisma.user.update({
      where: { id: session.user.id },
      data: { plan: plan as PlanInterval, pendingPlan: null },
    });

    console.log(`[upgrade] User ${session.user.id}: trial → plano ${plan} agendado (trial mantido até expirar)`);
  } else {
    // Plano ativo: troca imediata com prorateamento
    await stripe.subscriptions.update(user.stripeSubId, {
      items: [{ id: currentItemId, price: newPriceId }],
      proration_behavior: "create_prorations",
    });

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + PLAN_DAYS[plan as PlanInterval]);

    await prisma.user.update({
      where: { id: session.user.id },
      data: { plan: plan as PlanInterval, planStatus: "active", planExpiresAt: expiresAt, pendingPlan: null },
    });

    console.log(`[upgrade] User ${session.user.id}: ${user.plan} → ${plan} (imediato)`);
  }
  return NextResponse.json({ success: true, plan });
}
