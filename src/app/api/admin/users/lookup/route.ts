import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { isAdmin } from "@/lib/admin";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/users/lookup?q=username|email
 * Resolve username ou email pra userId.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    const me = session?.user?.id
      ? await prisma.user.findUnique({
          where: { id: session.user.id },
          select: { email: true },
        })
      : null;
    if (!isAdmin(me?.email)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim();
    if (!q) {
      return NextResponse.json({ error: "q obrigatório" }, { status: 400 });
    }

    const isEmail = q.includes("@");
    const user = await prisma.user.findFirst({
      where: isEmail
        ? { email: q.toLowerCase() }
        : { username: q.replace(/^@/, "") },
      select: { id: true, name: true, email: true, username: true },
    });

    if (!user) {
      return NextResponse.json({ error: "Não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ userId: user.id, user });
  } catch (error) {
    console.error("[/api/admin/users/lookup GET]", error);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
