import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authorizeFamilyAdmin } from "@/lib/family-invite";

export const dynamic = "force-dynamic";

// GET /api/familia/admin/list?secret=...
// Lista os pedidos de teste da família (pendentes primeiro, depois liberados).
export async function GET(request: NextRequest) {
  const secret = request.nextUrl.searchParams.get("secret");
  const ok = await authorizeFamilyAdmin(secret);
  if (!ok) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 });
  }

  const users = await prisma.user.findMany({
    where: { isTestUser: true, familyApprovalStatus: { not: null } },
    select: {
      id: true,
      name: true,
      email: true,
      familyApprovalStatus: true,
      familyApprovedAt: true,
      planExpiresAt: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "desc" }],
  });

  // Pendentes no topo.
  const order: Record<string, number> = { pending: 0, approved: 1, rejected: 2 };
  users.sort(
    (a, b) =>
      (order[a.familyApprovalStatus || "rejected"] ?? 9) -
      (order[b.familyApprovalStatus || "rejected"] ?? 9),
  );

  const res = NextResponse.json({ users });
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
}
