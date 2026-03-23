import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getAuthedStravaClient, deauthorizeStrava } from "@/lib/strava";

export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Revoke token if possible
    const client = await getAuthedStravaClient(session.user.id);
    if (client) {
      try {
        await deauthorizeStrava(client.accessToken);
      } catch {
        // Not critical if deauthorize fails
      }
    }

    // Delete integration
    await prisma.stravaIntegration.deleteMany({
      where: { userId: session.user.id },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Strava disconnect error:", error);
    return NextResponse.json({ error: "Failed to disconnect" }, { status: 500 });
  }
}
