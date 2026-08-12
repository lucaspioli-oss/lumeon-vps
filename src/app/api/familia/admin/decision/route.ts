import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authorizeFamilyAdmin, FAMILY_TRIAL_DAYS_DEFAULT } from "@/lib/family-invite";

// POST /api/familia/admin/decision
// Body: { secret?, userId, action: "approve" | "reject" }
// Aprovar libera o acesso por `trialDays` (default 60); recusar bloqueia.
export async function POST(request: Request) {
  try {
    const { secret, userId, action } = await request.json();

    const ok = await authorizeFamilyAdmin(secret);
    if (!ok) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
    }
    if (!userId || typeof userId !== "string") {
      return NextResponse.json({ error: "userId ausente" }, { status: 400 });
    }
    if (action !== "approve" && action !== "reject") {
      return NextResponse.json({ error: "Ação inválida" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, isTestUser: true, familyApprovalStatus: true },
    });
    if (!user || !user.isTestUser || !user.familyApprovalStatus) {
      return NextResponse.json({ error: "Usuário de teste não encontrado" }, { status: 404 });
    }

    if (action === "approve") {
      // Quantos dias de acesso: usa o trialDays do convite (se houver) ou 60.
      let trialDays = FAMILY_TRIAL_DAYS_DEFAULT;
      const invite = secret
        ? await prisma.familyInvite.findUnique({
            where: { adminToken: secret },
            select: { trialDays: true },
          })
        : null;
      if (invite?.trialDays && invite.trialDays > 0) trialDays = invite.trialDays;

      const expiresAt = new Date(Date.now() + trialDays * 24 * 60 * 60 * 1000);

      await prisma.user.update({
        where: { id: userId },
        data: {
          familyApprovalStatus: "approved",
          familyApprovedAt: new Date(),
          planStatus: "active", // libera o gate (getEffectivePlan → active enquanto não expira)
          planExpiresAt: expiresAt,
        },
      });
      return NextResponse.json({ message: "Acesso liberado", expiresAt: expiresAt.toISOString() });
    }

    // reject
    await prisma.user.update({
      where: { id: userId },
      data: {
        familyApprovalStatus: "rejected",
        planStatus: null,
        planExpiresAt: null,
      },
    });
    return NextResponse.json({ message: "Pedido recusado" });
  } catch (error) {
    console.error("[familia/admin/decision] Error:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
