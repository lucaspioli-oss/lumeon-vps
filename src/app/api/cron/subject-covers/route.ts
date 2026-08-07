import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { drainPendingCovers } from "@/server/estudos/cover";

/**
 * POST /api/cron/subject-covers
 * GET  /api/cron/subject-covers
 *
 * Rede de segurança das capas ilustradas: resolve as matérias que ficaram sem capa
 * porque a Etapa 2 não rodou (matéria manual), porque o teto diário estourou naquele
 * momento, ou porque o modelo falhou. Os degraus 1-3 são de graça; só a geração
 * consome cota, e o teto global do dia é o disjuntor.
 *
 * Auth: `Authorization: Bearer <CRON_SECRET>`, validado em tempo constante.
 *
 * Crontab (root) sugerido — 1×/dia, fora do pico. A linha exata fica em
 * docs/estudos-subject-covers.md.
 */
async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const limitRaw = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 50) : 10;

  const startedAt = new Date().toISOString();
  try {
    const summary = await drainPendingCovers(limit);
    return NextResponse.json({ ok: true, startedAt, finishedAt: new Date().toISOString(), ...summary });
  } catch (error) {
    console.error("[cron/subject-covers] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
// Cada geração leva 10–25s e o lote roda em série.
export const maxDuration = 300;
