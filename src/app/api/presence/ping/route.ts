import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { touchLastSeen } from "@/lib/last-seen";

/**
 * POST /api/presence/ping
 * Atualiza lastSeenAt do usuário (debounced no servidor). Chamado
 * periodicamente pelo PresenceProvider enquanto o app está aberto, para
 * alimentar o fallback "visto há X" quando o usuário fica offline.
 */
export async function POST() {
  const session = await auth();
  if (session?.user?.id) {
    touchLastSeen(session.user.id);
  }
  return NextResponse.json({ ok: true });
}
