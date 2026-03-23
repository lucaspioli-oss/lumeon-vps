import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token");

    if (!token) {
      return NextResponse.json({ valid: false, error: "Token ausente" }, { status: 400 });
    }

    const invite = await prisma.inviteToken.findUnique({
      where: { token },
      select: { used: true, expiresAt: true },
    });

    if (!invite) {
      return NextResponse.json({ valid: false, error: "Convite inválido" }, { status: 404 });
    }
    if (invite.used) {
      return NextResponse.json({ valid: false, error: "Este convite já foi utilizado" }, { status: 409 });
    }
    if (invite.expiresAt < new Date()) {
      return NextResponse.json({ valid: false, error: "Este convite expirou" }, { status: 410 });
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error("[invite/validate] Error:", error);
    return NextResponse.json({ valid: false, error: "Erro interno" }, { status: 500 });
  }
}
