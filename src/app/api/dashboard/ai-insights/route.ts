import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canUseDashboardAnalysis, logAiUsage } from "@/lib/ai-usage";
import { requireActivePlan } from "@/lib/require-plan";
import {
  aggregateDashboardData,
  generateDashboardAnalysis,
  computeDashboardDataHash,
} from "@/lib/ai-dashboard-analysis";

/**
 * GET /api/dashboard/ai-insights
 * Returns availability status (rate limit, cached analysis info)
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const rateLimit = await canUseDashboardAnalysis(session.user.id);

    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId: session.user.id, type: "dashboard" } },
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
    console.error("[Dashboard Analysis] GET error:", error);
    return NextResponse.json({ error: "Falha ao verificar disponibilidade" }, { status: 500 });
  }
}

/**
 * POST /api/dashboard/ai-insights
 * Generates (or returns cached) AI dashboard analysis
 */
export async function POST() {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const userId = session.user.id;

    // 1. Aggregate data
    const snapshot = await aggregateDashboardData(userId);

    // Check minimum data
    const hasActivity = snapshot.habits.total > 0 || snapshot.tasks.totalCreated > 0 || snapshot.meals.daysWithData > 0;
    if (!hasActivity) {
      return NextResponse.json({
        error: "insufficient_data",
        message: "Precisamos de pelo menos alguns dias de atividade para gerar uma análise.",
      }, { status: 400 });
    }

    const dataHash = computeDashboardDataHash(snapshot);

    // 2. Check cache
    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId, type: "dashboard" } },
    });

    if (cached && cached.expiresAt > new Date() && cached.dataHash === dataHash) {
      return NextResponse.json({
        analysis: cached.analysisJson,
        cached: true,
        cachedAt: cached.createdAt.toISOString(),
      });
    }

    // 3. Rate limit check
    const rateLimit = await canUseDashboardAnalysis(userId);
    if (!rateLimit.allowed) {
      return NextResponse.json({
        error: "rate_limited",
        message: `Você já usou suas ${rateLimit.limit} análises deste mês.`,
        used: rateLimit.used,
        limit: rateLimit.limit,
      }, { status: 429 });
    }

    // 4. Generate analysis
    const { result, usage } = await generateDashboardAnalysis(snapshot);

    // 5. Cache result
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
    await prisma.aiInsightCache.upsert({
      where: { userId_type: { userId, type: "dashboard" } },
      create: {
        userId,
        type: "dashboard",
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
      type: "dashboard_analysis",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
    });

    return NextResponse.json({
      analysis: result,
      cached: false,
      remaining: rateLimit.remaining - 1,
    });
  } catch (error) {
    console.error("[Dashboard Analysis] POST error:", error);
    return NextResponse.json({ error: "Falha ao gerar análise do dashboard" }, { status: 500 });
  }
}
