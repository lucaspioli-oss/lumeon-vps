/**
 * Cron — ressincroniza a carteira de investimentos de quem já a usa.
 *
 * Roda DEPOIS do fechamento do fin-core (`0 7 * * 1-6` UTC), que é quem baixa o
 * COTAHIST do pregão e remarca as posições. Sincronizar antes disso copiaria o
 * preço da véspera.
 *
 * Linha sugerida no crontab do root (⚠️ o crontab desta VPS roda em UTC):
 *
 *   30 8 * * 1-6 S=$(grep -m1 '^CRON_SECRET=' /home/ubuntu/lumeon/.env | cut -d= -f2-); curl -fsS --max-time 300 -H "Authorization: Bearer $S" https://lumeonapp.com/api/cron/sync-investments >> /var/log/lumeon-investments.log 2>&1
 *
 * ⚠️ A leitura do segredo PRECISA ser comando próprio terminado em `;`. Escrito
 * como `S=$(...) curl -H "...$S"`, o shell expande `$S` ANTES de a atribuição de
 * prefixo valer, e o header sai vazio — 401 silencioso, todo dia.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { finCoreConfigured } from "@/lib/fin-core-client";
import { syncPortfolio } from "@/lib/investments";

export const maxDuration = 300;

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();

  if (!finCoreConfigured()) {
    // Sem chave não há o que sincronizar. 200 de propósito: é configuração
    // ausente, não falha — um 500 diário encheria o log de ruído.
    return NextResponse.json({ ok: true, skipped: "fin-core não configurado", startedAt });
  }

  try {
    // Só quem já tem carteira. A primeira sincronização de um usuário acontece
    // no primeiro acesso à tela, não aqui — o cron não deve criar titular no
    // fin-core para quem nunca usou a feature.
    const users = await prisma.investmentPortfolioSync.findMany({ select: { userId: true } });

    let synced = 0;
    const failures: Array<{ userId: string; code?: string }> = [];

    // Sequencial de propósito: cada sync dispara uma remarcação no fin-core, que
    // é um processo só. Paralelizar aqui disputaria CPU com o próprio serviço.
    for (const { userId } of users) {
      const result = await syncPortfolio(userId);
      if (result.ok) synced++;
      else failures.push({ userId, code: result.errorCode });
    }

    return NextResponse.json({
      ok: true,
      startedAt,
      finishedAt: new Date().toISOString(),
      users: users.length,
      synced,
      failed: failures.length,
      failures,
    });
  } catch (error) {
    console.error("[cron/sync-investments] failed", error);
    return NextResponse.json(
      { ok: false, startedAt, error: "sync failed" },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;
