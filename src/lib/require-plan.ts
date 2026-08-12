import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { getEffectivePlan } from "@/lib/plan/effective-plan";

/**
 * Checks if the current user has an active plan (active or trialing).
 * Reads directly from DB — does NOT rely on JWT session (which can be stale).
 * Returns the session if valid, or a 403 JSON response if blocked.
 */
export async function requireActivePlan() {
  const session = await auth();
  if (!session?.user?.id) {
    return { blocked: true as const, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }

  if (isAdmin(session.user.email)) {
    return { blocked: false as const, session };
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      plan: true,
      planStatus: true,
      planExpiresAt: true,
      iapPlan: true,
      iapPlanStatus: true,
      iapPlanExpiresAt: true,
      iapGracePeriodExpiresAt: true,
      iapEnvironment: true,
    },
  });

  const effective = getEffectivePlan(user ?? {
    plan: null, planStatus: null, planExpiresAt: null,
    iapPlan: null, iapPlanStatus: null, iapPlanExpiresAt: null, iapGracePeriodExpiresAt: null,
  });

  if (effective.status !== "active" && effective.status !== "trialing") {
    return {
      blocked: true as const,
      response: NextResponse.json(
        { error: "Seu plano está inativo. Atualize em /assinatura", code: "PLAN_INACTIVE" },
        { status: 403 }
      ),
    };
  }

  return { blocked: false as const, session };
}
