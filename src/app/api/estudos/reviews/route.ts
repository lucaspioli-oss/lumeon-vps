import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// GET — revisões pendentes do usuário (devidas hoje por padrão; ?scope=all para todas)
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope"); // "all" | null (hoje)

    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);

    const reviews = await prisma.studyReview.findMany({
      where: {
        userId: session.user.id,
        status: "pending",
        ...(scope === "all" ? {} : { scheduledFor: { lte: endOfToday } }),
      },
      include: {
        topic: {
          select: {
            name: true,
            notes: true,
            subject: { select: { name: true, color: true } },
          },
        },
      },
      orderBy: { scheduledFor: "asc" },
      take: 100,
    });

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    return NextResponse.json({
      reviews: reviews.map((r) => ({
        id: r.id,
        topicId: r.topicId,
        topicName: r.topic.name,
        topicNotes: r.topic.notes,
        subjectName: r.topic.subject?.name ?? null,
        subjectColor: r.topic.subject?.color ?? null,
        scheduledFor: r.scheduledFor.toISOString(),
        intervalDays: r.intervalDays,
        stage: r.stage,
        overdue: r.scheduledFor < startOfToday,
      })),
    });
  } catch (error) {
    console.error("[Estudos] Erro ao listar revisões:", error);
    return NextResponse.json({ error: "Falha ao carregar revisões" }, { status: 500 });
  }
}
