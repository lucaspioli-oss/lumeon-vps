import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Limpa qualquer razão de pausa ("inactivity" do job ou "user_kept" do usuário),
  // permitindo reativar tanto pelo aviso quanto pelas configurações.
  await prisma.settings.updateMany({
    where: { userId: session.user.id, notifPausedReason: { not: null } },
    data: { notifPausedReason: null },
  });

  return NextResponse.json({ ok: true });
}
