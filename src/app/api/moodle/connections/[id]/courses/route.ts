import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * GET /api/moodle/connections/[id]/courses — lista os cursos da connection,
 * marcando os já importados (studySubjectId).
 */
export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    const owned = await prisma.moodleConnection.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "Conexão não encontrada" }, { status: 404 });
    }

    const courses = await prisma.moodleCourse.findMany({
      where: { connectionId: id },
      select: {
        id: true,
        moodleCourseId: true,
        shortName: true,
        fullName: true,
        category: true,
        studySubjectId: true,
        lastSyncedAt: true,
      },
      orderBy: { fullName: "asc" },
    });

    return NextResponse.json({ courses });
  } catch (error) {
    console.error("[Moodle] Erro ao listar cursos:", error);
    return NextResponse.json({ error: "Falha ao listar cursos" }, { status: 500 });
  }
}
