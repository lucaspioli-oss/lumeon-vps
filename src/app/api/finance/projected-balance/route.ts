import { NextResponse } from "next/server";
import { requireAuth, serverError } from "@/lib/api-helpers";
import {
  projectMonthEndBalance,
  forecastMonthlyBalance,
  getMonthlyHistory,
} from "@/lib/finance/projections";

// GET /api/finance/projected-balance — saldo previsto do mês corrente
//                                       + forecast 3 meses + histórico 6 meses
export async function GET() {
  const authed = await requireAuth();
  if (!authed.ok) return authed.response;

  try {
    const userId = authed.session.user.id;
    const [projection, forecast, history] = await Promise.all([
      projectMonthEndBalance(userId),
      forecastMonthlyBalance(userId, 3),
      getMonthlyHistory(userId, 6),
    ]);
    return NextResponse.json({ projection, forecast, history });
  } catch (error) {
    return serverError("compute projection", error);
  }
}
