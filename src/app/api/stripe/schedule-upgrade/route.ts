import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";

const VALID_UPGRADES: PlanInterval[] = ["quarterly", "annual"];

// Tolerância (ms) pra divergência entre a renewsAt confirmada pelo cliente e a do Stripe.
// O current_period_end pode mudar em segundos entre o preview e a confirmação.
// Aceitamos diferenças até 5 minutos pra não gerar falso negativo.
const RENEW_TOLERANCE_MS = 5 * 60 * 1000;

function getClientIp(request: NextRequest): string | null {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip");
}

// POST — agendar upgrade para próxima renovação
//
// Body obrigatório:
//   newPlan: "quarterly" | "annual"
//   confirmedAmountCents: number  (valor exato que o usuário viu no modal)
//   confirmedRenewsAt: string ISO (data exata que o usuário viu no modal)
//
// Recusa se valor/data não baterem com o Stripe — defesa contra:
//   1. Chamadas diretas à API sem passar pelo modal
//   2. Modal stale (preço/data mudou entre abrir e confirmar)
export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const { newPlan, confirmedAmountCents, confirmedRenewsAt } = body as {
    newPlan?: string;
    confirmedAmountCents?: number;
    confirmedRenewsAt?: string;
  };

  if (!newPlan || !VALID_UPGRADES.includes(newPlan as PlanInterval)) {
    return NextResponse.json({ error: "Plano inválido" }, { status: 400 });
  }
  if (typeof confirmedAmountCents !== "number" || confirmedAmountCents <= 0) {
    return NextResponse.json({ error: "Confirmação de valor obrigatória" }, { status: 400 });
  }
  if (!confirmedRenewsAt || isNaN(new Date(confirmedRenewsAt).getTime())) {
    return NextResponse.json({ error: "Confirmação de data obrigatória" }, { status: 400 });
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
  if (user.pendingPlan) {
    return NextResponse.json({ error: "Já existe um upgrade agendado" }, { status: 400 });
  }
  if (!PRICE_IDS[newPlan as PlanInterval]) {
    return NextResponse.json({ error: "Plano não disponível" }, { status: 400 });
  }

  // Valida que o valor confirmado bate com o preço oficial do Stripe
  const price = await stripe.prices.retrieve(PRICE_IDS[newPlan as PlanInterval]);
  const realAmountCents = price.unit_amount;
  if (realAmountCents == null || realAmountCents !== confirmedAmountCents) {
    return NextResponse.json({
      error: "Valor divergente. Atualize a página e tente novamente.",
      expectedCents: realAmountCents,
    }, { status: 409 });
  }

  const sub = await stripe.subscriptions.retrieve(user.stripeSubId);
  const renewsAt = new Date(sub.current_period_end * 1000);
  const confirmedRenewsDate = new Date(confirmedRenewsAt);
  const drift = Math.abs(renewsAt.getTime() - confirmedRenewsDate.getTime());
  if (drift > RENEW_TOLERANCE_MS) {
    return NextResponse.json({
      error: "Data de renovação divergente. Atualize a página e tente novamente.",
      expectedRenewsAt: renewsAt.toISOString(),
    }, { status: 409 });
  }

  // Cancela ao fim do período atual
  await stripe.subscriptions.update(user.stripeSubId, { cancel_at_period_end: true });

  await prisma.user.update({
    where: { id: session.user.id },
    data: { pendingPlan: newPlan, upgradeRemindedAt: null },
  });

  // Audit log — prova de que o usuário confirmou valor e data
  await prisma.planChangeLog.create({
    data: {
      userId: session.user.id,
      action: "schedule_upgrade",
      fromPlan: user.plan,
      toPlan: newPlan,
      amountCents: realAmountCents,
      confirmedAmountCents,
      scheduledFor: renewsAt,
      confirmedRenewsAt: confirmedRenewsDate,
      stripeSubId: user.stripeSubId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? null,
    },
  });

  console.log(`[schedule-upgrade] User ${session.user.id}: ${user.plan} → ${newPlan} em ${renewsAt.toISOString()} (R$ ${(realAmountCents / 100).toFixed(2)})`);
  return NextResponse.json({ success: true, renewsAt: renewsAt.toISOString(), newPlan });
}

// DELETE — cancelar upgrade agendado
export async function DELETE(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { plan: true, stripeSubId: true, pendingPlan: true },
  });

  if (!user?.pendingPlan) {
    return NextResponse.json({ error: "Nenhum upgrade agendado" }, { status: 400 });
  }

  if (user.stripeSubId) {
    await stripe.subscriptions.update(user.stripeSubId, { cancel_at_period_end: false });
  }

  const previousPending = user.pendingPlan;
  await prisma.user.update({
    where: { id: session.user.id },
    data: { pendingPlan: null, upgradeRemindedAt: null },
  });

  await prisma.planChangeLog.create({
    data: {
      userId: session.user.id,
      action: "cancel_upgrade",
      fromPlan: user.plan,
      toPlan: previousPending,
      stripeSubId: user.stripeSubId,
      ip: getClientIp(request),
      userAgent: request.headers.get("user-agent") ?? null,
    },
  });

  return NextResponse.json({ success: true });
}
