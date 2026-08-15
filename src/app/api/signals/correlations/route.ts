import { NextRequest, NextResponse } from "next/server";
import { requireActivePlan } from "@/lib/require-plan";
import { computeCorrelations, MIN_ABS_RHO, MIN_PAIRED_DAYS } from "@/lib/signals/analyze";

/**
 * GET /api/signals/correlations?days=90
 *
 * Devolve SÓ estatística: os pares que passaram nos filtros (com `rho` e `n`) e os
 * que não têm dado suficiente. Nenhuma frase interpretando número sai daqui — a
 * interpretação é do coach (/api/month/ai-insights), e ele só narra o que este
 * cálculo achou.
 *
 * A tela dedicada do app pode consumir esta rota no futuro; a v1 inteira aparece
 * dentro do card de insight que já existe.
 */
export async function GET(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;

    const raw = Number(new URL(request.url).searchParams.get("days") ?? 90);
    const days = Number.isFinite(raw) ? Math.min(365, Math.max(30, Math.trunc(raw))) : 90;

    const report = await computeCorrelations(result.session.user.id, days);

    return NextResponse.json({
      ...report,
      thresholds: { minPairedDays: MIN_PAIRED_DAYS, minAbsRho: MIN_ABS_RHO },
    });
  } catch (error) {
    console.error("[signals] correlations error:", error);
    return NextResponse.json({ error: "Falha ao calcular correlações" }, { status: 500 });
  }
}
