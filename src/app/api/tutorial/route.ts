import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { parseSelectedFeatures } from "@/lib/modules";

/**
 * GET /api/tutorial
 * Returns selectedFeatures + tutorialCompleted for the current user.
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [user, settings] = await Promise.all([
      prisma.user.findUnique({
        where: { id: session.user.id },
        select: { selectedFeatures: true, onboardingCompleted: true },
      }),
      prisma.settings.findUnique({
        where: { userId: session.user.id },
        select: { tutorialCompleted: true },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // parseSelectedFeatures mapeia IDs legados (nutricao→refeicao etc)
    // e garante o núcleo (habitos, quarto) sempre presente.
    const selectedFeatures = parseSelectedFeatures(user.selectedFeatures);

    return NextResponse.json({
      selectedFeatures,
      tutorialCompleted: settings?.tutorialCompleted ?? false,
      onboardingCompleted: user.onboardingCompleted,
    });
  } catch (error) {
    console.error("GET /api/tutorial error:", error);
    return NextResponse.json(
      { error: "Failed to fetch tutorial state" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/tutorial
 * Marks the tutorial as completed.
 */
export async function POST() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    await prisma.settings.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        tutorialCompleted: true,
      },
      update: {
        tutorialCompleted: true,
      },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("POST /api/tutorial error:", error);
    return NextResponse.json(
      { error: "Failed to complete tutorial" },
      { status: 500 }
    );
  }
}
