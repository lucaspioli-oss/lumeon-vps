import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

/**
 * DELETE /api/moodle/connections/[id] — remove a connection do usuário.
 * Cascade (schema) apaga MoodleCourse + MoodleSyncLog. StudySubject importado
 * permanece (SetNull no studySubjectId), só deixa de sincronizar.
 */
export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { id } = await params;

    // deleteMany com ownership embutida: count 0 = não é do user (não vaza existência).
    const res = await prisma.moodleConnection.deleteMany({
      where: { id, userId: session.user.id },
    });
    if (res.count === 0) {
      return NextResponse.json({ error: "Conexão não encontrada" }, { status: 404 });
    }

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[Moodle] Erro ao remover connection:", error);
    return NextResponse.json({ error: "Falha ao remover conexão" }, { status: 500 });
  }
}
