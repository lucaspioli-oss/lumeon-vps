import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rate-limit";
import { syncConnection, SyncAlreadyRunningError } from "@/server/moodle/sync";
import { requireActivePlan } from "@/lib/require-plan";

/**
 * POST /api/moodle/connections/[id]/sync — sync on-demand de uma connection.
 * Rate-limit 1/min por (user, connection). 409 se já há um sync em andamento.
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
    const { id } = await params;

    const rl = rateLimit(`moodle-sync:${userId}:${id}`, 1, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Aguarde um instante antes de sincronizar de novo." }, { status: 429 });
    }

    // Ownership: 404 se não pertence ao user (não vaza existência).
    const owned = await prisma.moodleConnection.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!owned) {
      return NextResponse.json({ error: "Conexão não encontrada" }, { status: 404 });
    }

    try {
      const result = await syncConnection(id, "manual");
      return NextResponse.json(result);
    } catch (err) {
      if (err instanceof SyncAlreadyRunningError) {
        return NextResponse.json({ error: "Sync já em andamento" }, { status: 409 });
      }
      throw err;
    }
  } catch (error) {
    console.error("[Moodle] Erro no sync on-demand:", error);
    return NextResponse.json({ error: "Falha ao sincronizar" }, { status: 500 });
  }
}
