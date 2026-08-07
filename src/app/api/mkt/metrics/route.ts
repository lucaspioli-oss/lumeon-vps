import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";
import { getMktMetrics } from "@/lib/mkt-metrics";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  // O middleware já barra /api/mkt para não-admin, mas a checagem aqui é a
  // garantia real: são dados de receita e não podem depender só do matcher.
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const force = req.nextUrl.searchParams.get("nocache") === "1";

  try {
    const data = await getMktMetrics(force);
    return NextResponse.json(data, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("[mkt/metrics] falha ao calcular métricas:", error);
    return NextResponse.json(
      { error: "Não foi possível calcular as métricas agora." },
      { status: 500 },
    );
  }
}
