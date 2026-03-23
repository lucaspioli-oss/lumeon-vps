import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const user = session?.user?.id ? await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true } }) : null;
    if (!isAdmin(user?.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") ?? undefined;
    const severity = searchParams.get("severity") ?? undefined;

    const reports = await prisma.bugReport.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(severity ? { severity } : {}),
      },
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(reports);
  } catch (error) {
    console.error("[admin/bug-reports] GET error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const session = await auth();
    const user = session?.user?.id ? await prisma.user.findUnique({ where: { id: session.user.id }, select: { email: true } }) : null;
    if (!isAdmin(user?.email)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const body = await request.json();
    const { id, status, adminNotes } = body;
    if (!id) return NextResponse.json({ error: "ID required" }, { status: 400 });

    const report = await prisma.bugReport.update({
      where: { id },
      data: {
        ...(status ? { status } : {}),
        ...(adminNotes !== undefined ? { adminNotes } : {}),
      },
    });

    return NextResponse.json(report);
  } catch (error) {
    console.error("[admin/bug-reports] PATCH error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
