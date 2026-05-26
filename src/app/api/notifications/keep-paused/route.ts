import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

// Usuário escolheu manter as notificações pausadas no aviso de boas-vindas.
// Trocamos a razão de "inactivity" para "user_kept": continua pausado (qualquer
// valor não-nulo silencia o envio), mas o modal — que só aparece para
// "inactivity" — não volta a aparecer. O job de inatividade também não re-pausa
// (ele filtra por notifPausedReason: null).
export async function POST() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await prisma.settings.updateMany({
    where: { userId: session.user.id, notifPausedReason: "inactivity" },
    data: { notifPausedReason: "user_kept" },
  });

  return NextResponse.json({ ok: true });
}
