import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { REWARDS } from "@/lib/constants";
import { calculateLevel } from "@/lib/levels";
import { getActiveDate } from "@/lib/server-date";
import { checkBadges } from "@/lib/badges";
import { logAudit } from "@/lib/audit";
import { requireActivePlan } from "@/lib/require-plan";

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Aceita ?date=YYYY-MM-DD para consultar outro dia (leitura apenas)
    const dateParam = request.nextUrl.searchParams.get("date");
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : await getActiveDate(session.user.id);

    const whereClause: any = { userId: session.user.id, date };

    const meals = await prisma.meal.findMany({
      where: whereClause,
      orderBy: { createdAt: "desc" },
      include: { items: true },
    });

    return NextResponse.json(meals);
  } catch (error) {
    console.error("Error fetching meals:", error);
    return NextResponse.json({ error: "Failed to fetch meals" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;

    const body = await request.json();
    const { type, quality, time, note, caloriesKcal, proteinG, carbsG, fatG, estimateSource, estimateJson, items } = body;
    type MealItemInput = { name: string; portion?: string; caloriesKcal?: number; proteinG?: number; carbsG?: number; fatG?: number; foodId?: string };
    const activeDate = await getActiveDate(session.user.id);

    // Permite registrar em dias anteriores, mas nunca no futuro
    let date = activeDate;
    if (body.date && /^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date <= activeDate) {
      date = body.date;
    }

    if (!type || !quality) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const meal = await prisma.meal.create({
      data: {
        date,
        type,
        quality,
        time,
        note,
        caloriesKcal: caloriesKcal != null ? Math.round(Number(caloriesKcal)) : null,
        proteinG: proteinG != null ? Math.round(Number(proteinG) * 10) / 10 : null,
        carbsG: carbsG != null ? Math.round(Number(carbsG) * 10) / 10 : null,
        fatG: fatG != null ? Math.round(Number(fatG) * 10) / 10 : null,
        estimateSource: estimateSource || null,
        estimateJson: estimateJson || null,
        userId: session.user.id,
        ...(Array.isArray(items) && items.length > 0
          ? {
              items: {
                create: (items as MealItemInput[]).map((item) => ({
                  name: String(item.name),
                  portion: item.portion || null,
                  caloriesKcal: item.caloriesKcal != null ? Math.round(Number(item.caloriesKcal)) : null,
                  proteinG: item.proteinG != null ? Math.round(Number(item.proteinG) * 10) / 10 : null,
                  carbsG: item.carbsG != null ? Math.round(Number(item.carbsG) * 10) / 10 : null,
                  fatG: item.fatG != null ? Math.round(Number(item.fatG) * 10) / 10 : null,
                  foodId: item.foodId ? String(item.foodId) : null,
                })),
              },
            }
          : {}),
      },
    });

    // Registra uso dos alimentos da biblioteca (alimenta o filtro "recent").
    // FK inválida (foodId inexistente) é ignorada para não quebrar o POST.
    if (Array.isArray(items)) {
      const foodIds = [...new Set((items as MealItemInput[]).map((i) => i.foodId).filter((x): x is string => !!x))];
      for (const foodId of foodIds) {
        await prisma.foodUsage
          .upsert({
            where: { userId_foodId: { userId: session.user.id, foodId } },
            create: { userId: session.user.id, foodId },
            update: { useCount: { increment: 1 }, lastUsedAt: new Date() },
          })
          .catch(() => {});
      }
    }

    // Uso da composição registrada (alimenta o filtro "Recentes" das abas Receitas e
    // Refeições salvas). Mesmo contrato do foodUsage acima: id inválido é engolido,
    // porque perder o registro da refeição por causa de uma métrica seria muito pior.
    // Sem isto, "Recentes" fica sempre vazio e degrada para o comportamento de "all".
    if (body.recipeId) {
      const recipeId = String(body.recipeId);
      await prisma.recipeUsage
        .upsert({
          where: { userId_recipeId: { userId: session.user.id, recipeId } },
          create: { userId: session.user.id, recipeId },
          update: { useCount: { increment: 1 }, lastUsedAt: new Date() },
        })
        .catch(() => {});
    }

    const currentStats = await prisma.userStats.findUnique({
      where: { userId: session.user.id },
    });
    const previousXp = currentStats?.totalXp ?? 0;
    const newXp = previousXp + REWARDS.MEAL_REGISTER.xp;
    const { level, title } = calculateLevel(newXp);

    await prisma.userStats.upsert({
      where: { userId: session.user.id },
      create: {
        userId: session.user.id,
        totalXp: REWARDS.MEAL_REGISTER.xp,
        totalCoins: REWARDS.MEAL_REGISTER.coins,
        globalStreak: 0,
        level,
        title,
      },
      update: {
        totalXp: { increment: REWARDS.MEAL_REGISTER.xp },
        totalCoins: { increment: REWARDS.MEAL_REGISTER.coins },
        level,
        title,
      },
    });

    logAudit({ userId: session.user.id, action: "xp_earn", amount: REWARDS.MEAL_REGISTER.xp, field: "totalXp", before: previousXp, after: newXp, source: "meal", detail: `Refeição: ${type}` }).catch(() => {});

    const newBadges = await checkBadges(session.user.id, "meal", { estimateSource });

    return NextResponse.json({
      meal,
      xp: REWARDS.MEAL_REGISTER.xp,
      coins: REWARDS.MEAL_REGISTER.coins,
      newBadges: newBadges.map(u => ({ ...u.badge, unlockedAt: u.unlockedAt.toISOString() })),
    });
  } catch (error) {
    console.error("Error creating meal:", error);
    return NextResponse.json({ error: "Failed to create meal" }, { status: 500 });
  }
}
