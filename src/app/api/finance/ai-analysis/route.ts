import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { canUseFinancialAnalysis } from "@/lib/ai-usage";
import { logAiUsage } from "@/lib/ai-usage";
import { requireActivePlan } from "@/lib/require-plan";
import {
  aggregateFinancialData,
  generateAnalysis,
  computeDataHash,
} from "@/lib/ai-financial-analysis";

/**
 * GET /api/finance/ai-analysis
 * Returns availability status (rate limit, cached analysis info)
 */
export async function GET() {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const rateLimit = await canUseFinancialAnalysis(session.user.id);

    // Check if cached analysis exists
    const cached = await prisma.aiFinancialAnalysis.findUnique({
      where: { userId: session.user.id },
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
    console.error("[AI Analysis] GET error:", error);
    return NextResponse.json({ error: "Falha ao verificar disponibilidade" }, { status: 500 });
  }
}

/**
 * POST /api/finance/ai-analysis
 * Generates (or returns cached) AI financial analysis
 */
export async function POST() {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;

    const userId = session.user.id;

    // 1. Aggregate data first (needed for hash check)
    const snapshot = await aggregateFinancialData(userId);

    // Check minimum data
    if (snapshot.monthlyTrends.length < 2) {
      return NextResponse.json({
        error: "insufficient_data",
        message: "Precisamos de pelo menos 2 meses de dados para gerar uma análise significativa.",
      }, { status: 400 });
    }

    const dataHash = computeDataHash(snapshot);

    // 2. Check cache
    const cached = await prisma.aiFinancialAnalysis.findUnique({
      where: { userId },
    });

    if (cached && cached.expiresAt > new Date() && cached.dataHash === dataHash) {
      return NextResponse.json({
        analysis: cached.analysisJson,
        cached: true,
        cachedAt: cached.createdAt.toISOString(),
      });
    }

    // 3. Rate limit check (only if we need to generate new)
    const rateLimit = await canUseFinancialAnalysis(userId);
    if (!rateLimit.allowed) {
      return NextResponse.json({
        error: "rate_limited",
        message: `Você já usou suas ${rateLimit.limit} análises deste mês.`,
        used: rateLimit.used,
        limit: rateLimit.limit,
      }, { status: 429 });
    }

    // 4. Generate analysis
    const { result, usage } = await generateAnalysis(snapshot);

    // 5. Cache result (upsert — one per user)
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h
    await prisma.aiFinancialAnalysis.upsert({
      where: { userId },
      create: {
        userId,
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

    // 5b. Award badge for finance analysis (non-blocking)
    const { checkBadges } = await import("@/lib/badges");
    checkBadges(userId, "finance_analysis").catch(() => {});

    // 6. Log usage
    await logAiUsage({
      userId,
      type: "financial_analysis",
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      metadata: {
        monthsCovered: snapshot.monthlyTrends.length,
        totalTransactions: snapshot.totalTransactions,
      },
    });

    return NextResponse.json({
      analysis: result,
      cached: false,
      remaining: rateLimit.remaining - 1,
    });
  } catch (error) {
    console.error("[AI Analysis] POST error:", error);
    return NextResponse.json({ error: "Falha ao gerar análise financeira" }, { status: 500 });
  }
}
