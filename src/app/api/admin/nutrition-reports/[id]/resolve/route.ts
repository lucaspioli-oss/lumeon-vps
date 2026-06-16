import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

async function requireAdmin() {
  const session = await auth();
  const user = session?.user?.id
    ? await prisma.user.findUnique({ where: { id: session.user.id }, select: { id: true, email: true } })
    : null;
  if (!isAdmin(user?.email)) return null;
  return user;
}

// POST /api/admin/nutrition-reports/[id]/resolve  body { action: "approve"|"reject", note?: string }
// approve → upsert no BarcodeProduct global (verified=true) com os valores do report.
// reject  → só marca rejected (override pessoal do usuário permanece).
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const { id } = await params;
    const body = await request.json();
    const action = body?.action;
    const note = typeof body?.note === "string" ? body.note.trim() || null : null;

    if (action !== "approve" && action !== "reject") {
      return NextResponse.json({ ok: false, error: "Ação inválida" }, { status: 400 });
    }

    const report = await prisma.nutritionReport.findUnique({ where: { id } });
    if (!report) {
      return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
    }

    const reviewMeta = {
      reviewedById: admin.id,
      reviewedAt: new Date(),
      adminNote: note,
    };

    if (action === "approve") {
      // Único ponto onde a base global muda. BarcodeProduct guarda só o núcleo
      // (sem micros); fibra/açúcar/sódio/etc. ficam apenas no report.
      const core = {
        name: report.name,
        brand: report.brand ?? undefined,
        servingSize: report.servingSize ?? undefined,
        per100g: report.per100g,
        caloriesKcal: report.caloriesKcal,
        proteinG: report.proteinG,
        carbsG: report.carbsG,
        fatG: report.fatG,
      };
      const [, updated] = await prisma.$transaction([
        prisma.barcodeProduct.upsert({
          where: { barcode: report.barcode },
          update: { ...core, verified: true },
          create: { barcode: report.barcode, ...core, verified: true, addedByUserId: report.userId, source: "moderation" },
        }),
        prisma.nutritionReport.update({ where: { id }, data: { status: "approved", ...reviewMeta } }),
      ]);
      return NextResponse.json({ ok: true, report: updated });
    }

    const updated = await prisma.nutritionReport.update({
      where: { id },
      data: { status: "rejected", ...reviewMeta },
    });
    return NextResponse.json({ ok: true, report: updated });
  } catch (error) {
    console.error("Error resolving nutrition report:", error);
    return NextResponse.json({ ok: false, error: "resolve_failed" }, { status: 500 });
  }
}
