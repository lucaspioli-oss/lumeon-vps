import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canUseMonthHabitsAnalysis, logAiUsage } from "@/lib/ai-usage";
import { requireActivePlan } from "@/lib/require-plan";
import {
  aggregateMonthHabitsData,
  generateMonthHabitsAnalysis,
  computeMonthHabitsDataHash,
} from "@/lib/ai-month-habits-analysis";
import { briefTopCorrelation, computeCorrelations } from "@/lib/signals/analyze";

/**
 * GET /api/month/ai-insights?year=2026&month=2
 * Returns availability status (rate limit, cached analysis info)
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const rateLimit = await canUseMonthHabitsAnalysis(session.user.id);

    const { year, month } = getYearMonth(request);
    const cacheType = `month_habits_${year}_${month}`;

    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId: session.user.id, type: cacheType } },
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
    console.error("[Month AI Insights] GET error:", error);
    return NextResponse.json({ error: "Falha ao verificar disponibilidade" }, { status: 500 });
  }
}

/**
 * POST /api/month/ai-insights?year=2026&month=2
 * Generates (or returns cached) AI monthly habits analysis
 */
export async function POST(request: NextRequest) {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const userId = session.user.id;
    const { year, month } = getYearMonth(request);
    const cacheType = `month_habits_${year}_${month}`;

    // 1. Aggregate data
    const snapshot = await aggregateMonthHabitsData(userId, year, month);

    if (snapshot.habits.length === 0 || snapshot.daysElapsed < 3) {
      return NextResponse.json({
        error: "insufficient_data",
        message: "Precisamos de pelo menos 3 dias de dados para gerar insights.",
      }, { status: 400 });
    }

    // Correlação entre sinais de wearable e dados do Lumeon. Quem não tem wearable
    // (ou não tem 21 dias pareados) recebe `null` aqui e a análise segue idêntica à
    // de hoje — a falha do cálculo NUNCA pode derrubar o insight que já funciona.
    const correlationReport = await computeCorrelations(userId, 90).catch((error) => {
      console.error("[Month AI Insights] correlação falhou, seguindo sem ela:", error);
      return null;
    });
    const correlation = correlationReport ? briefTopCorrelation(correlationReport) : null;

    const dataHash = computeMonthHabitsDataHash(snapshot, correlation);

    // 2. Check cache
    const cached = await prisma.aiInsightCache.findUnique({
      where: { userId_type: { userId, type: cacheType } },
    });

    if (cached && cached.expiresAt > new Date() && cached.dataHash === dataHash) {
      return NextResponse.json({
        analysis: cached.analysisJson,
        cached: true,
        cachedAt: cached.createdAt.toISOString(),
      });
    }

    // 3. Rate limit check
    const rateLimit = await canUseMonthHabitsAnalysis(userId);
    if (!rateLimit.allowed) {
      return NextResponse.json({
        error: "rate_limited",
        message: `Você já usou suas ${rateLimit.limit} análises deste mês.`,
        used: rateLimit.used,
        limit: rateLimit.limit,
      }, { status: 429 });
    }

    // 4. Generate analysis
    const { result, usage } = await generateMonthHabitsAnalysis(snapshot, correlation);

    // 5. Cache result (24h)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await prisma.aiInsightCache.upsert({
      where: { userId_type: { userId, type: cacheType } },
      create: {
        userId,
        type: cacheType,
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
      type: "month_habits_analysis",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      metadata: {
        month: snapshot.month,
        habitsCount: snapshot.habits.length,
        daysElapsed: snapshot.daysElapsed,
        withCorrelation: correlation != null,
      },
    });

    return NextResponse.json({
      analysis: result,
      cached: false,
      remaining: rateLimit.remaining - 1,
    });
  } catch (error) {
    console.error("[Month AI Insights] POST error:", error);
    return NextResponse.json({ error: "Falha ao gerar insights do mês" }, { status: 500 });
  }
}

function getYearMonth(request: NextRequest): { year: number; month: number } {
  const url = new URL(request.url);
  const now = new Date();
  const year = parseInt(url.searchParams.get("year") || String(now.getFullYear()));
  const month = parseInt(url.searchParams.get("month") || String(now.getMonth())); // 0-indexed
  return { year, month };
}
