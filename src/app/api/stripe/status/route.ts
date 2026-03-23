import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { plan: true, planStatus: true, planExpiresAt: true, pendingPlan: true, stripeSubId: true },
  });

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Check if plan has expired
  const isExpired = user.planExpiresAt && new Date(user.planExpiresAt) < new Date();
  const active = user.planStatus === "active" && !isExpired;

  // If there's a pending upgrade, get the renewal date from Stripe
  let renewsAt: string | null = null;
  if (user.pendingPlan && user.stripeSubId) {
    try {
      const sub = await import("@/lib/stripe").then(m => m.stripe.subscriptions.retrieve(user.stripeSubId!));
      renewsAt = new Date(sub.current_period_end * 1000).toISOString();
    } catch {}
  }

  return NextResponse.json({
    plan: user.plan,
    status: isExpired ? "expired" : user.planStatus,
    expiresAt: user.planExpiresAt,
    active,
    pendingPlan: user.pendingPlan ?? null,
    renewsAt,
  });
}
