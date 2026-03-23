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

    if (!integration) {
      return NextResponse.json({ connected: false });
    }

    return NextResponse.json({
      connected: true,
      athleteName: [integration.firstName, integration.lastName].filter(Boolean).join(" "),
      profileImageUrl: integration.profileImageUrl,
      lastSyncAt: integration.lastSyncAt?.toISOString(),
    });
  } catch (error) {
    return NextResponse.json({ connected: false });
  }
}
