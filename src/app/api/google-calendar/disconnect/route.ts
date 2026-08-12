import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAuthedClient } from "@/lib/google-calendar";
import { requireActivePlan } from "@/lib/require-plan";

export async function POST() {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    // Revoke token if possible
    const client = await getAuthedClient(session.user.id);
    if (client) {
      try {
        await client.oauth2Client.revokeCredentials();
      } catch {
        // Not critical if revoke fails
      }
    }

    // Delete integration
    await prisma.googleCalendarIntegration.deleteMany({
      where: { userId: session.user.id },
    });

    // NÃO limpa googleEventId — se o usuário reconectar a mesma conta,
    // os IDs ainda são válidos e evitam duplicação. Se mudar de conta,
    // o callback detecta a mudança de email e limpa antes de re-sincronizar.

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Google Calendar disconnect error:", error);
    return NextResponse.json({ error: "Failed to disconnect" }, { status: 500 });
  }
}
