import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { REWARDS } from "@/lib/constants";
import { checkLevelUp } from "@/lib/levels";
import { getServerDate } from "@/lib/server-date";

// GET - Obter consumo de água de uma data
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // SEGURANÇA: Usa data do servidor
    const date = getServerDate();

    const waterIntake = await prisma.waterIntake.findUnique({
      where: {
        userId_date: {
          userId: session.user.id,
          date,
        },
      },
    });

    if (!waterIntake) {
      return NextResponse.json({
        milliliters: 0,
        goalReached: false,
        date,
      });
    }

    return NextResponse.json(waterIntake);
  } catch (error) {
    console.error("Error fetching water intake:", error);
    return NextResponse.json(
      { error: "Failed to fetch water intake" },
      { status: 500 }
    );
  }
}

// POST - Adicionar água
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const { milliliters } = body;
    // SEGURANÇA: Ignora data do cliente, usa data do servidor
    const date = getServerDate();

    if (!milliliters || milliliters <= 0) {
      return NextResponse.json(
        { error: "Invalid milliliters amount" },
        { status: 400 }
      );
    }

    // Buscar stats e settings do usuário
    const [currentStats, settings] = await Promise.all([
      prisma.userStats.findUnique({
        where: { userId: session.user.id },
      }),
      prisma.settings.findUnique({
        where: { userId: session.user.id },
      }),
    ]);

    if (!currentStats) {
      return NextResponse.json({ error: "User stats not found" }, { status: 404 });
    }

    // Meta personalizada do usuário (padrão 2500ml)
    const waterGoalMl = settings?.waterGoalMl || 2500;

    // Buscar ou criar registro de água do dia
    const existingWater = await prisma.waterIntake.findUnique({
      where: {
        userId_date: {
          userId: session.user.id,
          date,
        },
      },
    });

    const newMilliliters = (existingWater?.milliliters || 0) + milliliters;
    const previousGoalReached = existingWater?.goalReached || false;
    const newGoalReached = newMilliliters >= waterGoalMl;

    // Atualizar ou criar registro
    const waterIntake = await prisma.waterIntake.upsert({
      where: {
        userId_date: {
          userId: session.user.id,
          date,
        },
      },
      update: {
        milliliters: newMilliliters,
        goalReached: newGoalReached,
      },
      create: {
        userId: session.user.id,
        date,
        milliliters: newMilliliters,
        goalReached: newGoalReached,
      },
    });

    // Calcular XP e moedas
    let xpEarned = REWARDS.WATER_GLASS.xp;
    let coinsEarned = REWARDS.WATER_GLASS.coins;

    // Bônus se atingiu a meta pela primeira vez hoje
    if (newGoalReached && !previousGoalReached) {
      xpEarned += REWARDS.WATER_GOAL_REACHED.xp;
      coinsEarned += REWARDS.WATER_GOAL_REACHED.coins;
    }

    // Atualizar stats
    const newTotalXp = currentStats.totalXp + xpEarned;
    const levelUpInfo = checkLevelUp(currentStats.totalXp, newTotalXp);

    const updatedStats = await prisma.userStats.update({
      where: { userId: session.user.id },
      data: {
        totalXp: newTotalXp,
        totalCoins: currentStats.totalCoins + coinsEarned,
        ...(levelUpInfo.leveledUp && {
          level: levelUpInfo.newLevel,
          title: levelUpInfo.newTitle,
        }),
      },
    });

    return NextResponse.json({
      waterIntake,
      xp: xpEarned,
      coins: coinsEarned,
      stats: updatedStats,
      ...(levelUpInfo.leveledUp && {
        leveledUp: true,
        newLevel: levelUpInfo.newLevel,
        newTitle: levelUpInfo.newTitle,
      }),
    });
  } catch (error) {
    console.error("Error adding water:", error);
    return NextResponse.json(
      { error: "Failed to add water intake" },
      { status: 500 }
    );
  }
}

// DELETE - Remover água (para desfazer)
export async function DELETE(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const searchParams = request.nextUrl.searchParams;
    const milliliters = parseInt(searchParams.get("milliliters") || "0");
    // SEGURANÇA: Usa data do servidor
    const date = getServerDate();

    if (!milliliters || milliliters <= 0) {
      return NextResponse.json(
        { error: "Invalid milliliters amount" },
        { status: 400 }
      );
    }

    // Buscar meta do usuário
    const settings = await prisma.settings.findUnique({
      where: { userId: session.user.id },
    });
    const waterGoalMl = settings?.waterGoalMl || 2500;

    const existingWater = await prisma.waterIntake.findUnique({
      where: {
        userId_date: {
          userId: session.user.id,
          date,
        },
      },
    });

    if (!existingWater) {
      return NextResponse.json({ error: "No water record found" }, { status: 404 });
    }

    const newMilliliters = Math.max(0, existingWater.milliliters - milliliters);
    const newGoalReached = newMilliliters >= waterGoalMl;

    if (newMilliliters === 0) {
      // Deletar registro se ficar zerado
      await prisma.waterIntake.delete({
        where: {
          userId_date: {
            userId: session.user.id,
            date,
          },
        },
      });

      return NextResponse.json({ milliliters: 0, goalReached: false });
    }

    // Atualizar registro
    const waterIntake = await prisma.waterIntake.update({
      where: {
        userId_date: {
          userId: session.user.id,
          date,
        },
      },
      data: {
        milliliters: newMilliliters,
        goalReached: newGoalReached,
      },
    });

    return NextResponse.json(waterIntake);
  } catch (error) {
    console.error("Error removing water:", error);
    return NextResponse.json(
      { error: "Failed to remove water intake" },
      { status: 500 }
    );
  }
}
