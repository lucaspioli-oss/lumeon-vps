import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const integration = await prisma.stravaIntegration.findUnique({
      where: { userId: session.user.id },
    });

    // A integração nativa do Strava saiu do ar (cobrança para criar o app); sem as
    // credenciais no ambiente, o card de conectar não deve nem aparecer.
    const configured = Boolean(process.env.STRAVA_CLIENT_ID);

    if (!integration) {
      return NextResponse.json({ connected: false, configured });
    }

    return NextResponse.json({
      connected: true,
      configured,
      athleteName: [integration.firstName, integration.lastName].filter(Boolean).join(" "),
      profileImageUrl: integration.profileImageUrl,
      lastSyncAt: integration.lastSyncAt?.toISOString(),
    });
  } catch {
    return NextResponse.json({ connected: false, configured: false });
  }
}
