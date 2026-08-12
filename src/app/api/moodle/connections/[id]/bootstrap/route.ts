import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { MoodleError, MoodleTokenInvalidError } from "@/server/moodle/client";
import { importCourseToPlan, type ImportConnCtx } from "@/server/moodle/import-course";
import { bootstrapSchema } from "@/server/moodle/schemas";
import { serializeStudyPlan } from "@/server/estudos/serialize";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/moodle/connections/[id]/bootstrap — setup de um clique.
 *
 * O app já sincronizou (syncNow) e montou a tela de revisão, onde o aluno escolheu as
 * disciplinas; aqui chegam só os `moodleCourseIds`. Este endpoint NÃO re-sincroniza e
 * NÃO decide heurística — ele cria/reusa um StudyPlan de faculdade ligado à conexão e
 * importa os cursos escolhidos (reusando a Etapa 1 do import; a Etapa 2 de IA é drenada
 * pelo cron moodle-ai). Idempotente: reusa o plano por `moodleConnectionId` e ignora
 * curso que já virou StudySubject.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const body = await request.json().catch(() => null);
    const parsed = bootstrapSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Dados inválidos", issues: parsed.error.issues },
        { status: 400 },
      );
    }
    // Dedup preservando a ordem de escolha do aluno.
    const moodleCourseIds = [...new Set(parsed.data.moodleCourseIds)];

    // Ownership: a conexão é do usuário.
    const connection = await prisma.moodleConnection.findFirst({
      where: { id, userId },
      select: { id: true, userId: true, siteUrl: true, encryptedToken: true },
    });
    if (!connection) {
      return NextResponse.json({ error: "Conexão não encontrada" }, { status: 404 });
    }

    // Plano de faculdade: reusa o existente desta conexão (idempotência) ou cria um novo
    // com título vazio (o app mostra o placeholder "Insira um nome para o plano").
    let plan = await prisma.studyPlan.findFirst({
      where: { userId, moodleConnectionId: id },
      select: { id: true, _count: { select: { subjects: true } } },
    });
    if (!plan) {
      const created = await prisma.studyPlan.create({
        data: {
          userId,
          title: "",
          studentType: "faculdade",
          origin: "manual",
          moodleConnectionId: id,
        },
        select: { id: true, _count: { select: { subjects: true } } },
      });
      plan = created;
    }

    const connCtx: ImportConnCtx = {
      id: connection.id,
      userId: connection.userId,
      siteUrl: connection.siteUrl,
      encryptedToken: connection.encryptedToken,
    };

    // Importa cada curso escolhido. `position` continua de onde o plano parou.
    let position = plan._count.subjects;
    let tokenInvalid = false;
    const failed: number[] = [];
    for (const moodleCourseId of moodleCourseIds) {
      try {
        const res = await importCourseToPlan(connCtx, moodleCourseId, plan.id, position);
        if (res.ok) position++; // só avança a ordem quando uma matéria nova foi criada
      } catch (err) {
        if (err instanceof MoodleTokenInvalidError) {
          // Token revogado: não adianta tentar os demais. Aborta o loop.
          tokenInvalid = true;
          break;
        }
        if (err instanceof MoodleError) {
          // Falha pontual de um curso (timeout/5xx): pula e segue (best-effort).
          failed.push(moodleCourseId);
          continue;
        }
        throw err;
      }
    }

    if (tokenInvalid) {
      return NextResponse.json(
        { error: "Sessão Moodle inválida. Reconecte a conta." },
        { status: 400 },
      );
    }

    // Recarrega o plano completo p/ a resposta (mesmo shape do GET /estudos/plan).
    const full = await prisma.studyPlan.findUnique({
      where: { id: plan.id },
      include: {
        subjects: {
          orderBy: { position: "asc" },
          include: {
            topics: { orderBy: { position: "asc" } },
            moodleCourse: { select: { moodleCourseId: true, connectionId: true } },
          },
        },
      },
    });
    if (!full) {
      return NextResponse.json({ error: "Falha ao carregar o plano" }, { status: 500 });
    }

    return NextResponse.json({ plan: serializeStudyPlan(full), failedCourseIds: failed });
  } catch (error) {
    console.error("[Moodle] Erro no bootstrap:", error);
    return NextResponse.json({ error: "Falha no setup automático" }, { status: 500 });
  }
}
