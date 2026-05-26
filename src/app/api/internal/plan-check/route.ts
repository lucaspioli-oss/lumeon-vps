import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getEffectivePlan } from "@/lib/plan/effective-plan";

// Lightweight endpoint for middleware to check plan status from DB
// Only accepts requests from the same server (internal)
export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("uid");
  if (!userId) return NextResponse.json({ status: null });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        plan: true, planStatus: true, planExpiresAt: true,
        iapPlan: true, iapPlanStatus: true, iapPlanExpiresAt: true, iapGracePeriodExpiresAt: true,
      },
    });
    if (!user) return NextResponse.json({ status: null });
    const effective = getEffectivePlan(user);
    return NextResponse.json({ status: effective.status });
  } catch {
    return NextResponse.json({ status: null });
  }
}
