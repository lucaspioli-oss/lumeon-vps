import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { completeReview, snoozeReview } from "@/server/estudos/reviews";
import { requireActivePlan } from "@/lib/require-plan";

// PATCH — conclui ou adia uma revisão; concede XP quando concluída.
// Qualquer outcome diferente de "done" (later/skipped) vira snooze para amanhã:
// o antigo "pular" encerrava a cadeia de revisões do tópico silenciosamente.
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const outcome: string = typeof body.outcome === "string" ? body.outcome : "done";

    if (outcome !== "done") {
      const snoozedTo = await snoozeReview(userId, id);
      if (!snoozedTo) {
        return NextResponse.json({ error: "Revisão não encontrada" }, { status: 404 });
      }
      return NextResponse.json({ ok: true, xp: 0, snoozedTo: snoozedTo.toISOString() });
    }

    const ok = await completeReview(userId, id, "done");
    if (!ok) {
      return NextResponse.json({ error: "Revisão não encontrada" }, { status: 404 });
    }

    // XP/coins por revisão concluída
    const xpEarned = REWARDS.STUDY_REVIEW_DONE.xp;
    const coinsEarned = REWARDS.STUDY_REVIEW_DONE.coins;

    const stats = await prisma.userStats.findUnique({ where: { userId } });
    const prevXp = stats?.totalXp ?? 0;
    const newXp = prevXp + xpEarned;
    const levelInfo = getLevelInfo(newXp);
    const levelUp = checkLevelUp(prevXp, newXp);

    await prisma.userStats.upsert({
      where: { userId },
      create: {
        userId,
        totalXp: xpEarned,
        totalCoins: coinsEarned,
        level: levelInfo.level,
        title: levelInfo.title,
        globalStreak: 0,
      },
      update: {
        totalXp: { increment: xpEarned },
        totalCoins: { increment: coinsEarned },
        level: levelInfo.level,
        title: levelInfo.title,
      },
    });

    logAudit({
      userId,
      action: "xp_earn",
      amount: xpEarned,
      field: "totalXp",
      before: prevXp,
      after: newXp,
      source: "estudos",
      detail: "Revisão concluída",
    }).catch(() => {});

    const newBadges = await checkBadges(userId, "estudos");

    return NextResponse.json({
      ok: true,
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp: levelUp.leveledUp,
      newLevel: levelUp.newLevel,
      newTitle: levelUp.newTitle,
      newBadges: newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao concluir revisão:", error);
    return NextResponse.json({ error: "Falha ao concluir revisão" }, { status: 500 });
  }
}
