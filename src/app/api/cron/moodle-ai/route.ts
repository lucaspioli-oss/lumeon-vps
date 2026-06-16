import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { runMoodleAiDrain } from "@/server/moodle/ai";

/**
 * POST /api/cron/moodle-ai
 * GET  /api/cron/moodle-ai
 *
 * Drena um lote de CourseMaterial pendentes (aiStatus=pending + processing stale),
 * baixa o arquivo, extrai texto e roda a IA → CourseScheduleItem + aiSummary/aiDocType,
 * respeitando o gating mensal por disciplina. O import/sync enfileiram (materiais nascem
 * pending); ESTE cron processa. Auth: `Authorization: Bearer <CRON_SECRET>`, validado em
 * tempo constante antes de qualquer trabalho.
 *
 * Crontab (root) sugerido — a cada 10 min, separado do moodle-sync. A linha exata fica
 * em docs/moodle-b2-ai.md (evita escrever a barra de fechamento de comentário aqui).
 */
async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const batchRaw = Number(url.searchParams.get("batch"));
  const batchSize = Number.isFinite(batchRaw) && batchRaw > 0 ? Math.min(batchRaw, 50) : 12;

  const startedAt = new Date().toISOString();
  try {
    const summary = await runMoodleAiDrain(batchSize);
    return NextResponse.json({ ok: true, startedAt, finishedAt: new Date().toISOString(), ...summary });
  } catch (error) {
    console.error("[cron/moodle-ai] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
// Análise de PDFs grandes + IA pode passar do default; dá folga ao runtime.
export const maxDuration = 300;
