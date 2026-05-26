import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { stripe, PRICE_IDS, PlanInterval } from "@/lib/stripe";

const VALID_UPGRADES: PlanInterval[] = ["quarterly", "annual"];

// GET /api/stripe/upgrade-preview?newPlan=annual
// Retorna os dados oficiais (do Stripe) que serão mostrados no modal de confirmação.
// O cliente DEVE devolver esses mesmos valores ao chamar POST /schedule-upgrade,
// pra evitar cobrança com preço/data divergentes do que o usuário aprovou.
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const newPlan = request.nextUrl.searchParams.get("newPlan") as PlanInterval | null;
  if (!newPlan || !VALID_UPGRADES.includes(newPlan)) {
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
  if (user.pendingPlan) {
    return NextResponse.json({ error: "Já existe um upgrade agendado" }, { status: 400 });
  }
  if (!PRICE_IDS[newPlan]) {
    return NextResponse.json({ error: "Plano não disponível" }, { status: 400 });
  }

  // Pega preço oficial do Stripe (jamais hardcode no client)
  const price = await stripe.prices.retrieve(PRICE_IDS[newPlan]);
  const amountCents = price.unit_amount ?? null;
  if (amountCents == null) {
    return NextResponse.json({ error: "Preço não disponível no Stripe" }, { status: 500 });
  }

  // Data exata da próxima renovação (quando o upgrade vai disparar)
  const sub = await stripe.subscriptions.retrieve(user.stripeSubId, {
    expand: ["default_payment_method"],
  });
  const renewsAt = new Date(sub.current_period_end * 1000).toISOString();

  // Cartão padrão (pra mostrar "Visa final 1899" no modal)
  let cardBrand: string | null = null;
  let cardLast4: string | null = null;
  const pm = sub.default_payment_method;
  if (pm && typeof pm !== "string" && pm.card) {
    cardBrand = pm.card.brand ?? null;
    cardLast4 = pm.card.last4 ?? null;
  }

  return NextResponse.json({
    currentPlan: user.plan,
    newPlan,
    amountCents,
    currency: price.currency,
    renewsAt,
    cardBrand,
    cardLast4,
  });
}
