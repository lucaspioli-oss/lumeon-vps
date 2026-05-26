import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { completeReview } from "@/server/estudos/reviews";

// PATCH — conclui (ou pula) uma revisão; concede XP quando concluída
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const body = await request.json().catch(() => ({}));
    const outcome: "done" | "skipped" = body.outcome === "skipped" ? "skipped" : "done";

    const ok = await completeReview(userId, id, outcome);
    if (!ok) {
      return NextResponse.json({ error: "Revisão não encontrada" }, { status: 404 });
    }

    if (outcome !== "done") {
      return NextResponse.json({ ok: true, xp: 0 });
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
