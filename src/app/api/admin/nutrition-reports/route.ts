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

// GET /api/admin/nutrition-reports?status=pending&limit=
// Lista reports + o BarcodeProduct atual de cada barcode (pra comparação).
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin) {
      return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
    }

    const sp = request.nextUrl.searchParams;
    const status = (sp.get("status") || "pending").toLowerCase();
    const allowed = new Set(["pending", "approved", "rejected", "all"]);
    const statusFilter = allowed.has(status) ? status : "pending";

    let limit = parseInt(sp.get("limit") || "50", 10);
    if (!Number.isFinite(limit) || limit <= 0) limit = 50;
    limit = Math.min(limit, 200);

    const reports = await prisma.nutritionReport.findMany({
      where: statusFilter === "all" ? {} : { status: statusFilter },
      orderBy: { createdAt: "desc" },
      take: limit,
      include: { user: { select: { id: true, name: true, email: true } } },
    });

    const barcodes = [...new Set(reports.map((r) => r.barcode))];
    const currents = barcodes.length
      ? await prisma.barcodeProduct.findMany({ where: { barcode: { in: barcodes } } })
      : [];
    const currentMap = new Map(currents.map((c) => [c.barcode, c]));

    const items = reports.map((r) => ({ ...r, current: currentMap.get(r.barcode) ?? null }));

    return NextResponse.json({ ok: true, reports: items });
  } catch (error) {
    console.error("Error listing nutrition reports:", error);
    return NextResponse.json({ ok: false, error: "list_failed" }, { status: 500 });
  }
}
