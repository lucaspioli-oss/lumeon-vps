import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { isAuthorizedCron } from "@/server/moodle/cron-auth";
import { computeUserBadge } from "@/lib/app-badge";
import { sendBadgeOnly } from "@/lib/push";

/**
 * GET/POST /api/cron/badge-refresh
 *
 * Reescreve o badge do ícone (o círculo vermelho) de quem tem device iOS ativo.
 *
 * Por que existe: o badge escrito pelo app persiste com o app fechado, mas SÓ o app
 * escreve — e o app só roda quando é aberto. Quem zerou o dia ontem e hoje não abriu
 * o Lumeon amanhece com o ícone limpo, justamente no dia em que mais queríamos
 * cobrar. Com o app encerrado, quem consegue escrever o círculo é o APNs.
 *
 * Manda o valor calculado INCLUSIVE `0`. Enviar só quando acende pareceria mais
 * econômico, mas deixaria o badge preso aceso em quem fechou o dia pelo navegador e
 * não abriu o app — exatamente o usuário que aprende a ignorar o círculo.
 *
 * Auth: header `Authorization: Bearer <CRON_SECRET>`.
 *
 * Agendamento: crontab do SO na VPS (NÃO há vercel.json). Ativação é do @devops:
 *   0 12,20 * * * curl -fsS --max-time 300 -H "Authorization: Bearer $CRON_SECRET" \
 *     https://lumeonapp.com/api/cron/badge-refresh >> /var/log/lumeon-badge.log 2>&1
 * 12h acende no meio do dia (sobra tarde pra reagir); 20h é o último empurrão antes
 * de o dia fechar. Duas rodadas também dão margem pra uma falhar.
 */

const STALE_DEVICE_DAYS = 30; // device parado há mais que isso não precisa de push
const BATCH_SIZE = 50;

async function handle(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = new Date().toISOString();
  const since = new Date(Date.now() - STALE_DEVICE_DAYS * 24 * 60 * 60 * 1000);

  // Alvo dirigido (?email= ou ?userId=): processa UM usuário só, ignorando o corte
  // de device parado. Existe para validar em device real sem despejar push na base
  // inteira — o risco de banner fantasma do badge-only só se prova num aparelho.
  const url = new URL(request.url);
  const onlyEmail = url.searchParams.get("email");
  const onlyUserId = url.searchParams.get("userId");

  let userIds: string[];
  if (onlyEmail || onlyUserId) {
    const user = await prisma.user.findFirst({
      where: onlyUserId ? { id: onlyUserId } : { email: onlyEmail! },
      select: { id: true },
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    userIds = [user.id];
  } else {
    const devices = await prisma.deviceToken.findMany({
      where: { platform: "ios", lastSeenAt: { gte: since } },
      select: { userId: true },
      distinct: ["userId"],
    });
    userIds = devices.map((d) => d.userId);
  }

  // Um único round-trip para os opt-outs. Settings pode não existir (usuários
  // antigos); nesse caso o default é enviar — mesma semântica do default true da
  // coluna, igual ao guard de `in-app-notifications.ts`.
  const optOuts = userIds.length
    ? await prisma.settings.findMany({
        where: { userId: { in: userIds }, pushEnabled: false },
        select: { userId: true },
      })
    : [];
  const pushDisabled = new Set(optOuts.map((s) => s.userId));

  const targets = userIds.filter((id) => !pushDisabled.has(id));

  let lit = 0;
  let cleared = 0;
  let failed = 0;

  // Lotes com allSettled: um token ruim não pode derrubar a rodada inteira.
  for (let i = 0; i < targets.length; i += BATCH_SIZE) {
    const batch = targets.slice(i, i + BATCH_SIZE);
    const results = await Promise.allSettled(
      batch.map(async (userId) => {
        const badge = await computeUserBadge(userId);
        await sendBadgeOnly(userId, badge);
        return badge;
      }),
    );

    for (const [index, result] of results.entries()) {
      if (result.status === "rejected") {
        failed++;
        console.error(`[cron/badge-refresh] user ${batch[index]}:`, result.reason);
      } else if (result.value > 0) {
        lit++;
      } else {
        cleared++;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    startedAt,
    finishedAt: new Date().toISOString(),
    devicesFound: userIds.length,
    skippedPushDisabled: pushDisabled.size,
    processed: targets.length,
    lit,
    cleared,
    failed,
  });
}

export const GET = handle;
export const POST = handle;
