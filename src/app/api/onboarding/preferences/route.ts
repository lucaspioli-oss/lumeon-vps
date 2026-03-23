import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { selectedFeatures } = await request.json();

    // Update both User and Settings onboardingCompleted for compatibility
    await Promise.all([
      prisma.user.update({
        where: { id: session.user.id },
        data: {
          selectedFeatures: JSON.stringify(selectedFeatures || []),
          onboardingCompleted: true,
        },
      }),
      prisma.settings.upsert({
        where: { userId: session.user.id },
        create: { userId: session.user.id, onboardingCompleted: true },
        update: { onboardingCompleted: true },
      }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Onboarding preferences error:", error);
    return NextResponse.json({ error: "Failed to save preferences" }, { status: 500 });
  }
}
