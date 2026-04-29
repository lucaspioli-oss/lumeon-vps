import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { z } from "zod";
import {
  parseQuery,
  requireAuth,
  serverError,
} from "@/lib/api-helpers";

const querySchema = z.object({
  acknowledged: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

// GET /api/finance/alerts?acknowledged=false&limit=10
export async function GET(request: NextRequest) {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;
  const query = parseQuery(request, querySchema);
  if (!query.ok) return query.response;

  try {
    const acked = query.data.acknowledged === "true";
    const alerts = await prisma.financialAlert.findMany({
      where: {
        userId: authed.session.user.id,
        ...(query.data.acknowledged !== undefined ? { acknowledged: acked } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: query.data.limit ?? 50,
    });
    return NextResponse.json({ alerts });
  } catch (error) {
    return serverError("list alerts", error);
  }
}
