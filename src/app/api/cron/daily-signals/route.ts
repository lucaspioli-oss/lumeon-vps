import { NextRequest, NextResponse } from "next/server";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { getServerDate } from "@/lib/server-date";
import { aggregateLumeonSignals } from "@/lib/signals/aggregate-lumeon";

/**
 * GET/POST /api/cron/daily-signals[?days=2]
 *
 * Fecha o dia do lado Lumeon na camada de sinais: agrega hábitos, finanças,
 * refeições, água e foco em `DailySignal`. Idempotente — reprocessar a mesma janela
 * produz o mesmo estado, então rodar de hora em hora é seguro e mantém o dia
 * corrente atualizado sem esperar a virada.
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Agendamento (crontab do root, que roda em BRT, não UTC):
 *   0 * * * * SECRET=$(grep '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2); \
 *     curl -fsS --max-time 280 -H "Authorization: Bearer $SECRET" \
 *     https://lumeonapp.com/api/cron/daily-signals >> /var/log/lumeon-signals.log 2>&1
 *
 * Backfill único do histórico (~90 dias), no deploy:
 *   curl ... "https://lumeonapp.com/api/cron/daily-signals?days=90"
 */

const MAX_BACKFILL_DAYS = 400;

function shiftDate(date: string, deltaDays: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + deltaDays * 86400000).toISOString().slice(0, 10);
}

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const raw = Number(new URL(request.url).searchParams.get("days") ?? 2);
  const days = Number.isFinite(raw)
    ? Math.min(MAX_BACKFILL_DAYS, Math.max(1, Math.trunc(raw)))
    : 2;

  // `getServerDate()` é a data local do servidor (America/Sao_Paulo) — janela, não
  // bucket. O dia de cada sinal continua saindo da string `date` de origem.
  const end = getServerDate();
  const start = shiftDate(end, -(days - 1));

  const startedAt = Date.now();
  const written = await aggregateLumeonSignals({ start, end });

  console.log(
    `[signals] agregação Lumeon ${start}..${end}: ${written} sinais em ${Date.now() - startedAt}ms`
  );

  return NextResponse.json({ ok: true, window: { start, end, days }, written });
}

export const GET = handle;
export const POST = handle;
