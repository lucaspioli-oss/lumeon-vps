import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET /api/pluggy/loans — Returns all loans for the current user
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const loans = await prisma.pluggyLoan.findMany({
      where: {
        pluggyItem: {
          userId: session.user.id,
          status: { not: "DISCONNECTED" },
        },
      },
      select: {
        id: true,
        productName: true,
        type: true,
        contractNumber: true,
        contractDate: true,
        contractAmount: true,
        currencyCode: true,
        dueDate: true,
        installmentPeriodicity: true,
        totalInstallments: true,
        paidInstallments: true,
        dueInstallments: true,
        pastDueInstallments: true,
        outstandingBalance: true,
        monthlyPayment: true,
        CET: true,
        lastSyncAt: true,
        pluggyItem: {
          select: { connectorName: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ loans });
  } catch (error) {
    console.error("[Loans API] Error:", error);
    return NextResponse.json({ error: "Failed to fetch loans" }, { status: 500 });
  }
}
