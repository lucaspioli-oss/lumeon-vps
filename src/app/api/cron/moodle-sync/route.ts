import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { syncAllConnections } from "@/server/moodle/sync";

/**
 * POST /api/cron/moodle-sync
 * GET  /api/cron/moodle-sync
 *
 * Sincroniza todas as connections Moodle sincronizáveis. Disparado pelo crontab do
 * sistema (ver doc no fim da Fase 3). Auth: `Authorization: Bearer <CRON_SECRET>`,
 * validado em tempo constante ANTES de qualquer trabalho.
 */
async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  try {
    const counters = await syncAllConnections();
    return NextResponse.json({ ok: true, startedAt, finishedAt: new Date().toISOString(), ...counters });
  } catch (error) {
    console.error("[cron/moodle-sync] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
