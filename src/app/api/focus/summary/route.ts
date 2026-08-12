/**
 * GET /api/focus/summary
 *
 * Modo Foco (iOS): agregado da evolução do Lu, somado entre todos os devices
 * do usuário (por userId). Fonte de verdade do tempo total de foco cumprido.
 *
 * 200: {
 *   totalMinutes: number,                  // soma de todos os trechos (move o Lu)
 *   daily: { "yyyy-MM-dd": number, ... },  // últimos 30 dias, só dias com minutos>0
 *   stage: "orb" | "soul" | "evolved"      // conveniência/paridade web; o app ignora
 * }
 *
 * 401 sem sessão (o app cai no cache local — offline-first).
 */

import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getFocusSummary } from "@/lib/focus-summary";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    return NextResponse.json(await getFocusSummary(session.user.id));
  } catch (error) {
    console.error("Error fetching focus summary:", error);
    return NextResponse.json({ error: "Failed to fetch focus summary" }, { status: 500 });
  }
}
