import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// Public endpoint — no auth required — used in /bem-vindo onboarding flow
export async function GET() {
  try {
    const [characters, rooms] = await Promise.all([
      prisma.characterTemplate.findMany({
        where: { available: true, isStarter: true },
        select: { id: true, name: true, previewUrl: true, starterGender: true },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.roomTemplate.findMany({
        where: { available: true, rarity: "common" },
        select: { id: true, name: true, previewUrl: true },
        orderBy: { sortOrder: "asc" },
      }),
    ]);

    return NextResponse.json({ characters, rooms });
  } catch (error) {
    console.error("Onboarding starters error:", error);
    return NextResponse.json({ error: "Failed to fetch starters" }, { status: 500 });
  }
}
