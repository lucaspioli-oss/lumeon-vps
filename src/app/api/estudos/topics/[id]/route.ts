import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { getLevelInfo, checkLevelUp } from "@/lib/levels";
import { scheduleReviewsForTopic } from "@/server/estudos/reviews";
import { serializeTopic } from "@/server/estudos/serialize";
import type { TopicStatus } from "@/types/estudos";
import { requireActivePlan } from "@/lib/require-plan";

const TOPIC_STATUSES: TopicStatus[] = ["todo", "studying", "done", "mastered"];

/** Retorna o tópico (id + status atual) se pertence a um plano do usuário. */
async function findOwnedTopic(topicId: string, userId: string) {
  return prisma.studyTopic.findFirst({
    where: { id: topicId, subject: { plan: { userId } } },
    select: { id: true, status: true },
  });
}

// PATCH — edita nome/status/posição/notas do tópico.
// Concluir um tópico (todo/studying → done/mastered) concede STUDY_TOPIC_DONE
// e agenda a 1ª revisão espaçada — antes, marcar tópicos não dava nada.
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

    const existing = await findOwnedTopic(id, userId);
    if (!existing) {
      return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    const body = await request.json();
    const data: Record<string, unknown> = {};
    if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
    if (typeof body.status === "string" && TOPIC_STATUSES.includes(body.status)) data.status = body.status;
    if ("notes" in body) data.notes = typeof body.notes === "string" && body.notes.trim() ? body.notes.trim() : null;
    if (typeof body.position === "number") data.position = Math.round(body.position);

    const topic = await prisma.studyTopic.update({ where: { id }, data });

    // Recompensa na transição de conclusão (não ao ciclar de volta)
    const wasOpen = existing.status === "todo" || existing.status === "studying";
    const nowDone = topic.status === "done" || topic.status === "mastered";
    let xpEarned = 0;
    let coinsEarned = 0;
    let newBadges: Awaited<ReturnType<typeof checkBadges>> = [];
    let leveledUp = false;

    if (wasOpen && nowDone && data.status) {
      xpEarned = REWARDS.STUDY_TOPIC_DONE.xp;
      coinsEarned = REWARDS.STUDY_TOPIC_DONE.coins;

      const stats = await prisma.userStats.findUnique({ where: { userId } });
      const prevXp = stats?.totalXp ?? 0;
      const newXp = prevXp + xpEarned;
      const levelInfo = getLevelInfo(newXp);
      leveledUp = checkLevelUp(prevXp, newXp).leveledUp;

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
        detail: "Tópico concluído",
      }).catch(() => {});

      await scheduleReviewsForTopic(userId, id).catch(() => false);
      newBadges = await checkBadges(userId, "estudos");
    }

    return NextResponse.json({
      topic: serializeTopic(topic),
      xp: xpEarned,
      coins: coinsEarned,
      leveledUp,
      newBadges: newBadges.map((u) => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao editar tópico:", error);
    return NextResponse.json({ error: "Falha ao editar tópico" }, { status: 500 });
  }
}

// DELETE — remove o tópico
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const { id } = await params;

    if (!(await findOwnedTopic(id, session.user.id))) {
      return NextResponse.json({ error: "Tópico não encontrado" }, { status: 404 });
    }

    await prisma.studyTopic.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[Estudos] Erro ao remover tópico:", error);
    return NextResponse.json({ error: "Falha ao remover tópico" }, { status: 500 });
  }
}
