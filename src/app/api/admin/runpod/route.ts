import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";
import { getAccountBilling, getPodBillingHistory } from "@/lib/runpod";

const RENDER_POD_ID = "dctg5ofqa74jxp";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { email: true },
    });

    if (!isAdmin(currentUser?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 86400000);
    const startTime = thirtyDaysAgo.toISOString();
    const endTime = now.toISOString();

    const [account, podBilling] = await Promise.all([
      getAccountBilling(),
      getPodBillingHistory(RENDER_POD_ID, startTime, endTime, "day"),
    ]);

    return NextResponse.json({
      account: account
        ? {
            balance: account.clientBalance,
            currentSpendPerHr: account.currentSpendPerHr,
            lifetimeSpend: account.clientLifetimeSpend,
            underBalance: account.underBalance,
            creditAlertThreshold: account.creditAlertThreshold,
            spendDetails: account.spendDetails,
          }
        : null,
      dailyCharges: (account?.dailyCharges ?? []).map((c) => ({
        date: c.updatedAt,
        amount: c.amount,
        podCharges: c.podCharges,
        diskCharges: c.diskCharges,
        type: c.type,
      })),
      podBilling: podBilling.map((b) => ({
        date: b.date,
        amount: b.amount,
        timeBilledMs: b.timeBilledMs,
      })),
    });
  } catch (error) {
    console.error("[Admin RunPod] Error:", error);
    return NextResponse.json({ error: "Failed to fetch RunPod data" }, { status: 500 });
  }
}
