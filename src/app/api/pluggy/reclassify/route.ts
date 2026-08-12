import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { requireActivePlan } from "@/lib/require-plan";

// PUT /api/pluggy/reclassify — Reclassifica uma transação Pluggy para outra categoria
export async function PUT(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { pluggyTransactionId, categoryName, categoryEmoji, macroGroup } = body;

    if (!pluggyTransactionId || !categoryName) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Verifica que a transação pertence ao usuário
    const pt = await prisma.pluggyTransaction.findUnique({
      where: { id: pluggyTransactionId },
      include: {
        pluggyAccount: {
          include: { pluggyItem: { select: { userId: true } } },
        },
      },
    });

    if (!pt || pt.pluggyAccount.pluggyItem.userId !== session.user.id) {
      return NextResponse.json({ error: "Transaction not found" }, { status: 404 });
    }

    // Atualiza a transação Pluggy
    await prisma.pluggyTransaction.update({
      where: { id: pluggyTransactionId },
      data: {
        aiCategory: categoryName,
        aiEmoji: categoryEmoji || "📌",
      },
    });

    // Atualiza ou cria o MerchantCategory para futuras transações do mesmo merchant
    if (pt.aiMerchant) {
      const merchantKey = pt.aiMerchant.toLowerCase().trim();
      await prisma.merchantCategory.upsert({
        where: {
          userId_merchantKey: {
            userId: session.user.id,
            merchantKey,
          },
        },
        create: {
          merchantKey,
          merchantName: pt.aiMerchant,
          aiCategory: categoryName,
          aiEmoji: categoryEmoji || "📌",
          macroGroup: macroGroup || "outros",
          userId: session.user.id,
        },
        update: {
          aiCategory: categoryName,
          aiEmoji: categoryEmoji || "📌",
          macroGroup: macroGroup || "outros",
        },
      });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error reclassifying pluggy transaction:", error);
    return NextResponse.json({ error: "Failed to reclassify" }, { status: 500 });
  }
}
