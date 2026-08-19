import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { requireActivePlan } from "@/lib/require-plan";

// GET — get single template with all exercises
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userId = session.user.id;
    const { id } = await params;

    const template = await prisma.workoutTemplate.findFirst({
      where: { id, userId },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { position: "asc" },
        },
        _count: { select: { sessions: true } },
      },
    });

    if (!template) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    return NextResponse.json({ template });
  } catch (error) {
    console.error("[Training] Error fetching template:", error);
    return NextResponse.json({ error: "Failed to load template" }, { status: 500 });
  }
}

// PUT — update template metadata
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.workoutTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const body = await request.json();

    const updated = await prisma.workoutTemplate.update({
      where: { id },
      data: {
        ...(body.name !== undefined && { name: body.name.trim() }),
        ...(body.label !== undefined && { label: body.label?.trim() || null }),
        ...(body.description !== undefined && { description: body.description?.trim() || null }),
        ...(body.color !== undefined && { color: body.color }),
        ...(body.position !== undefined && { position: body.position }),
      },
      include: {
        exercises: {
          include: { exercise: true },
          orderBy: { position: "asc" },
        },
        _count: { select: { sessions: true } },
        sessions: {
          where: { status: "completed" },
          orderBy: { finishedAt: "desc" },
          take: 1,
          select: { date: true, finishedAt: true },
        },
      },
    });

    // Esta rota devolvia o template cru, enquanto GET (lista e individual) e POST
    // devolvem `{ template }` e a lista ainda acrescenta lastSessionDate/lastSessionAt.
    // A web nunca sentiu porque só olha `res.ok` e descarta o corpo, mas o app Flutter
    // parseia a resposta: o campo ausente virava null no cast e a edição aparecia como
    // "Falha ao salvar" mesmo já tendo gravado (e o app abortava antes de enviar os
    // exercícios). Devolvemos os três formatos de uma vez para consertar pelo servidor,
    // sem depender de build novo na loja.
    const { sessions, ...rest } = updated;
    const template = {
      ...rest,
      lastSessionDate: sessions[0]?.date ?? null,
      lastSessionAt: sessions[0]?.finishedAt ?? null,
    };

    return NextResponse.json({ ...template, template });
  } catch (error) {
    console.error("[Training] Error updating template:", error);
    return NextResponse.json({ error: "Failed to update template" }, { status: 500 });
  }
}

// DELETE — soft delete (isActive: false)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;
    const { id } = await params;

    const existing = await prisma.workoutTemplate.findFirst({
      where: { id, userId },
    });
    if (!existing) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    await prisma.workoutTemplate.update({
      where: { id },
      data: { isActive: false },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[Training] Error deleting template:", error);
    return NextResponse.json({ error: "Failed to delete template" }, { status: 500 });
  }
}
