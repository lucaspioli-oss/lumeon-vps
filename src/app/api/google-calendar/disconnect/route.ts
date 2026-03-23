import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAuthedClient } from "@/lib/google-calendar";

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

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
