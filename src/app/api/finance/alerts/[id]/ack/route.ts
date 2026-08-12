import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireAuth, serverError, requireAuthWithPlan } from "@/lib/api-helpers";

// POST /api/finance/alerts/[id]/ack — marcar alerta como lido
export async function POST(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const authed = await requireAuthWithPlan();
  if (!authed.ok) return authed.response;

  try {
    const { id } = await context.params;
    const existing = await prisma.financialAlert.findFirst({
      where: { id, userId: authed.session.user.id },
      select: { id: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    }
    await prisma.financialAlert.update({
      where: { id },
      data: { acknowledged: true, acknowledgedAt: new Date() },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError("ack alert", error);
  }
}
