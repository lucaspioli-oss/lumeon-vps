import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/db";
import { getEffectivePlan } from "@/lib/plan/effective-plan";

/**
 * GET /api/internal/plan-check?uid=...
 *
 * Consulta interna do middleware (Edge não roda Prisma). NÃO é rota pública:
 * exige o segredo em `x-internal-secret`. Sem ele, qualquer um podia enumerar
 * o status de plano de qualquer userId.
 *
 * Se INTERNAL_API_SECRET não estiver configurado, o endpoint recusa tudo
 * (fail-closed) — o middleware trata a recusa caindo no status do JWT.
 */
function isAuthorized(req: NextRequest): boolean {
  const expected = process.env.INTERNAL_API_SECRET;
  if (!expected) return false;
  const got = req.headers.get("x-internal-secret");
  if (!got) return false;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const userId = req.nextUrl.searchParams.get("uid");
  if (!userId) return NextResponse.json({ status: null });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        plan: true, planStatus: true, planExpiresAt: true,
        iapPlan: true, iapPlanStatus: true, iapPlanExpiresAt: true, iapGracePeriodExpiresAt: true, iapEnvironment: true,
      },
    });
    if (!user) return NextResponse.json({ status: null });
    const effective = getEffectivePlan(user);
    return NextResponse.json({ status: effective.status });
  } catch {
    return NextResponse.json({ status: null });
  }
}
