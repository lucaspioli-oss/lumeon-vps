import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// GET /api/familia/validate?token=...
// Confirma que o link de cadastro da família é válido e está ativo.
export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token");
    if (!token) {
      return NextResponse.json({ valid: false, error: "Link ausente" }, { status: 400 });
    }

    const invite = await prisma.familyInvite.findUnique({
      where: { token },
      select: { active: true },
    });

    if (!invite) {
      return NextResponse.json({ valid: false, error: "Link inválido" }, { status: 404 });
    }
    if (!invite.active) {
      return NextResponse.json({ valid: false, error: "Este link foi desativado" }, { status: 410 });
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("[familia/validate] Error:", error);
    return NextResponse.json({ valid: false, error: "Erro interno" }, { status: 500 });
  }
}
