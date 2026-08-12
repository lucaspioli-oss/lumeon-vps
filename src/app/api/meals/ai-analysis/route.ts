import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canUseMealAnalysis, logAiUsage } from "@/lib/ai-usage";
import { requireActivePlan } from "@/lib/require-plan";
import {
  aggregateMealData,
  generateMealAnalysis,
  computeMealDataHash,
} from "@/lib/ai-meals-analysis";

/**
 * GET /api/meals/ai-analysis
 * Returns availability status (rate limit, cached analysis info)
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const rateLimit = await canUseMealAnalysis(session.user.id);

    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId: session.user.id, type: "meals" } },
      select: { createdAt: true, expiresAt: true },
    });

    const hasCache = cached != null && cached.expiresAt > new Date();

    return NextResponse.json({
      available: rateLimit.allowed || hasCache,
      remaining: rateLimit.remaining,
      limit: rateLimit.limit,
      used: rateLimit.used,
      hasCache,
      cachedAt: hasCache ? cached!.createdAt.toISOString() : null,
    });
  } catch (error) {
    console.error("[Meal Analysis] GET error:", error);
    return NextResponse.json({ error: "Falha ao verificar disponibilidade" }, { status: 500 });
  }
}

/**
 * POST /api/meals/ai-analysis
 * Generates (or returns cached) AI meal analysis
 */
export async function POST() {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const userId = session.user.id;

    // 1. Aggregate data
    const snapshot = await aggregateMealData(userId);

    // Check minimum data
    if (snapshot.daysWithData < 3) {
      return NextResponse.json({
        error: "insufficient_data",
        message: "Precisamos de pelo menos 3 dias de refeições registradas para gerar uma análise.",
      }, { status: 400 });
    }

    const dataHash = computeMealDataHash(snapshot);

    // 2. Check cache
    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId, type: "meals" } },
    });

    if (cached && cached.expiresAt > new Date() && cached.dataHash === dataHash) {
      return NextResponse.json({
        analysis: cached.analysisJson,
        cached: true,
        cachedAt: cached.createdAt.toISOString(),
      });
    }

    // 3. Rate limit check
    const rateLimit = await canUseMealAnalysis(userId);
    if (!rateLimit.allowed) {
      return NextResponse.json({
        error: "rate_limited",
        message: `Você já usou suas ${rateLimit.limit} análises deste mês.`,
        used: rateLimit.used,
        limit: rateLimit.limit,
      }, { status: 429 });
    }

    // 4. Generate analysis
    const { result, usage } = await generateMealAnalysis(snapshot);

    // 5. Cache result
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
    await prisma.aiInsightCache.upsert({
      where: { userId_type: { userId, type: "meals" } },
      create: {
        userId,
        type: "meals",
        analysisJson: result as unknown as Record<string, unknown>,
        dataHash,
        expiresAt,
      },
      update: {
        analysisJson: result as unknown as Record<string, unknown>,
        dataHash,
        expiresAt,
        createdAt: new Date(),
      },
    });

    // 6. Log usage
    await logAiUsage({
      userId,
      type: "meal_analysis",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      metadata: {
        daysWithData: snapshot.daysWithData,
        totalMeals: snapshot.totalMeals,
      },
    });

    return NextResponse.json({
      analysis: result,
      cached: false,
      remaining: rateLimit.remaining - 1,
    });
  } catch (error) {
    console.error("[Meal Analysis] POST error:", error);
    return NextResponse.json({ error: "Falha ao gerar análise alimentar" }, { status: 500 });
  }
}
