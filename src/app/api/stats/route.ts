import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { calculateLevel } from "@/lib/levels";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let stats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });

    if (!stats) {
      stats = await prisma.userStats.create({
        data: { 
          userId: session.user.id, 
          totalXp: 0, 
          totalCoins: 0, 
          globalStreak: 0,
          level: 1,
          title: "Iniciante"
        },
      });
    } else {
      // Recalcula nível baseado no XP (para garantir consistência)
      const { level, title } = calculateLevel(stats.totalXp);
      if (stats.level !== level || stats.title !== title) {
        stats = await prisma.userStats.update({
          where: { userId: session.user.id },
          data: { level, title },
        });
      }
    }

    return NextResponse.json(stats);
  } catch (error) {
    return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}
