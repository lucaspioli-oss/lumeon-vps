import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getEffectivePlan, isPlanActive } from "@/lib/plan/effective-plan";
import { isCourtesyAccess } from "@/lib/plan/courtesy";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      plan: true, planStatus: true, planExpiresAt: true,
      iapPlan: true, iapPlanStatus: true, iapPlanExpiresAt: true, iapGracePeriodExpiresAt: true, iapEnvironment: true,
      pendingPlan: true, stripeSubId: true,
    },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const effective = getEffectivePlan(user);
  const active = isPlanActive(effective);

  // If there's a pending upgrade, get the renewal date from Stripe
  let renewsAt: string | null = null;
  if (user.pendingPlan && user.stripeSubId) {
    try {
      const sub = await import("@/lib/stripe").then(m => m.stripe.subscriptions.retrieve(user.stripeSubId!));
      renewsAt = new Date(sub.current_period_end * 1000).toISOString();
    } catch {}
  }

  return NextResponse.json({
    plan: effective.plan,
    status: effective.status,
    expiresAt: effective.expiresAt,
    active,
    pendingPlan: user.pendingPlan ?? null,
    renewsAt,
    subscriptionSource: effective.source,
    // Acesso de cortesia (plan="courtesy", sem Stripe/IAP): a UI mostra copy
    // própria — "cortesia ativa até X" / "cortesia encerrada" — em vez de tratar
    // como assinatura paga ou expirada.
    courtesy: isCourtesyAccess(user),
  });
}
