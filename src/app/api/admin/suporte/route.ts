import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export async function GET(request: NextRequest) {
  const session = await auth();
  if (!isAdmin(session?.user?.email)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const type = searchParams.get("type"); // "bug" | "suporte" | null (all)

  const where: Record<string, unknown> = {};
  if (status) where.status = status;
  if (type) where.type = type;

  const [tickets, counts] = await Promise.all([
    prisma.bugReport.findMany({
      where,
      include: {
        user: { select: { name: true, email: true } },
        replies: { orderBy: { createdAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.bugReport.groupBy({
      by: ["type", "status"],
      _count: true,
    }),
  ]);

  // Calcula contagens por tipo e status
  const summary = {
    suporteAberto: 0,
    suporteTotal: 0,
    bugAberto: 0,
    bugTotal: 0,
  };
  for (const c of counts) {
    if (c.type === "suporte") {
      summary.suporteTotal += c._count;
      if (c.status === "aberto" || c.status === "em_andamento") summary.suporteAberto += c._count;
    } else {
      summary.bugTotal += c._count;
      if (c.status === "aberto" || c.status === "em_andamento") summary.bugAberto += c._count;
    }
  }

  return NextResponse.json({ tickets, summary });
}
