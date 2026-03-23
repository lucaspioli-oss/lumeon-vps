import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";

const VALID_UPGRADES: PlanInterval[] = ["quarterly", "annual"];

// POST — agendar upgrade para próxima renovação
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { newPlan } = await request.json();
  if (!VALID_UPGRADES.includes(newPlan)) {
    return NextResponse.json({ error: "Plano inválido" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { plan: true, planStatus: true, stripeSubId: true, pendingPlan: true },
  });

  if (!user?.stripeSubId || user.planStatus !== "active") {
    return NextResponse.json({ error: "Sem assinatura ativa" }, { status: 400 });
  }
  if (user.plan === newPlan) {
    return NextResponse.json({ error: "Você já está neste plano" }, { status: 400 });
  }
  if (!PRICE_IDS[newPlan as PlanInterval]) {
    return NextResponse.json({ error: "Plano não disponível" }, { status: 400 });
  }

  const sub = await stripe.subscriptions.retrieve(user.stripeSubId);
  const renewsAt = new Date(sub.current_period_end * 1000);

  // Cancela ao fim do período atual
  await stripe.subscriptions.update(user.stripeSubId, { cancel_at_period_end: true });

  await prisma.user.update({
    where: { id: session.user.id },
    data: { pendingPlan: newPlan },
  });

  console.log(`[schedule-upgrade] User ${session.user.id}: ${user.plan} → ${newPlan} em ${renewsAt.toISOString()}`);
  return NextResponse.json({ success: true, renewsAt: renewsAt.toISOString(), newPlan });
}

// DELETE — cancelar upgrade agendado
export async function DELETE() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { stripeSubId: true, pendingPlan: true },
  });

  if (!user?.pendingPlan) {
    return NextResponse.json({ error: "Nenhum upgrade agendado" }, { status: 400 });
  }

  if (user.stripeSubId) {
    await stripe.subscriptions.update(user.stripeSubId, { cancel_at_period_end: false });
  }

  await prisma.user.update({
    where: { id: session.user.id },
    data: { pendingPlan: null },
  });

  return NextResponse.json({ success: true });
}
