import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/familia/me-status
// Usado pela tela de espera para detectar a liberação sem depender do refresh
// do JWT (lê o estado direto do banco).
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ status: null }, { status: 401 });
  }
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { familyApprovalStatus: true },
  });
  const res = NextResponse.json({ status: user?.familyApprovalStatus ?? null });
  res.headers.set("Cache-Control", "private, no-store, max-age=0");
  return res;
}
