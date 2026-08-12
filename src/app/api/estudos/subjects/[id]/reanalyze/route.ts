import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { reanalyzeMoodleSubject, drainMoodleSubject } from "@/server/moodle/ai";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/estudos/subjects/[id]/reanalyze
 *
 * Re-roda a Etapa 2 (IA) da disciplina: reseta o aiStatus de TODOS os materiais para
 * `pending` (limpando hash/resultado) e dispara o processamento. Responde 202 imediato
 * com `status: "analyzing"` (o app já polla via GET moodle-content); o drain roda em
 * background e o cron `moodle-ai` é a rede de segurança caso o processo reinicie.
 *
 * Auth: sessão (mesmo padrão das demais rotas /estudos). Sem body.
 *
 * Resposta 202: { status: "analyzing" | "ready", materialsQueued: number }
 * Erros: 401 (sem sessão), 404 (matéria inexistente/alheia ou sem vínculo Moodle).
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;
    const userId = session.user.id;
    const { id: subjectId } = await params;

    // Ownership via plano (404 não vaza existência).
    const subject = await prisma.studySubject.findFirst({
      where: { id: subjectId, plan: { userId } },
      select: { id: true, moodleCourse: { select: { id: true } } },
    });
    if (!subject) {
      return NextResponse.json({ error: "Matéria não encontrada" }, { status: 404 });
    }
    if (!subject.moodleCourse) {
      return NextResponse.json(
        { error: "Matéria não vinculada a um curso Moodle" },
        { status: 404 },
      );
    }

    const result = await reanalyzeMoodleSubject(subjectId);

    // Dispara o processamento em background (VPS é processo longo). O cron cobre falhas.
    void drainMoodleSubject(subjectId).catch((err) => {
      console.error("[Estudos] drain pós-reanalyze falhou:", err);
    });

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    console.error("[Estudos] Erro no reanalyze:", error);
    return NextResponse.json({ error: "Falha ao reanalisar" }, { status: 500 });
  }
}
