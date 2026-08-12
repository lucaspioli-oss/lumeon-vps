/**
 * POST /api/shop/purchase-minutes
 *
 * Modo Foco (iOS): debita coins e concede minutos de acesso a apps
 * bloqueados via Screen Time. O device aplica o bloqueio; quem cobra é
 * o servidor — saldo SEMPRE validado aqui, nunca confiar no app.
 *
 * Body: { packageId: string, requestId: string (UUID v4, por compra) }
 * 200:  { minutes: number, grantedAt: string ISO-8601, coinsRemaining: number }
 *
 * Erros (o app mapeia por status):
 *   400 pacote/body inválido · 401 sem sessão ·
 *   402 { error, code: "insufficient_coins", required, available } ·
 *   429 rate-limit
 *
 * Idempotência: requestId reenviado (retry de rede) NÃO debita de novo —
 * devolve a compra original com o saldo atual. Unique composto
 * (userId, requestId) em FocusMinutesPurchase.
 */

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { rateLimit } from "@/lib/rate-limit";
import { getFocusPackage } from "@/lib/focus-packages";
import { requireActivePlan } from "@/lib/require-plan";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sentinela para o decrement condicional (saldo insuficiente dentro da tx)
class InsufficientCoinsError extends Error {}

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    const rl = rateLimit(`focus-minutes:${userId}`, 10, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    let body: { packageId?: unknown; requestId?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    const { packageId, requestId } = body;
    if (typeof requestId !== "string" || !UUID_REGEX.test(requestId)) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    // Tabela canônica — o app só manda o id, preço/minutos são do servidor
    const pkg = getFocusPackage(packageId);
    if (!pkg) {
      return NextResponse.json({ error: "Pacote inválido" }, { status: 400 });
    }

    // Idempotência: retry de rede devolve a compra original sem debitar
    const existing = await prisma.focusMinutesPurchase.findUnique({
      where: { userId_requestId: { userId, requestId } },
    });
    if (existing) {
      const stats = await prisma.userStats.findUnique({
        where: { userId },
        select: { totalCoins: true },
      });
      return NextResponse.json({
        minutes: existing.minutes,
        grantedAt: existing.createdAt.toISOString(),
        coinsRemaining: stats?.totalCoins ?? 0,
      });
    }

    try {
      const { purchase, coinsRemaining } = await prisma.$transaction(async (tx) => {
        // Decrement CONDICIONAL: valida saldo e debita no mesmo statement.
        // count === 0 ⇒ saldo insuficiente (ou UserStats inexistente).
        const debited = await tx.userStats.updateMany({
          where: { userId, totalCoins: { gte: pkg.priceCoins } },
          data: { totalCoins: { decrement: pkg.priceCoins } },
        });
        if (debited.count === 0) {
          throw new InsufficientCoinsError();
        }

        const purchase = await tx.focusMinutesPurchase.create({
          data: {
            userId,
            packageId: pkg.id,
            minutes: pkg.minutes,
            coinsSpent: pkg.priceCoins,
            requestId,
          },
        });

        const stats = await tx.userStats.findUnique({
          where: { userId },
          select: { totalCoins: true },
        });

        return { purchase, coinsRemaining: stats?.totalCoins ?? 0 };
      });

      logAudit({
        userId,
        action: "focus_minutes_purchase",
        amount: -pkg.priceCoins,
        field: "totalCoins",
        before: coinsRemaining + pkg.priceCoins,
        after: coinsRemaining,
        source: "focus",
        detail: `Modo Foco: ${pkg.minutes} min (${pkg.id})`,
        snapshot: true,
      }).catch(() => {});

      return NextResponse.json({
        minutes: purchase.minutes,
        grantedAt: purchase.createdAt.toISOString(),
        coinsRemaining,
      });
    } catch (error) {
      if (error instanceof InsufficientCoinsError) {
        const stats = await prisma.userStats.findUnique({
          where: { userId },
          select: { totalCoins: true },
        });
        return NextResponse.json(
          {
            error: "Moedas insuficientes",
            code: "insufficient_coins",
            required: pkg.priceCoins,
            available: stats?.totalCoins ?? 0,
          },
          { status: 402 }
        );
      }

      // Race de dois POSTs idênticos simultâneos: o unique (userId, requestId)
      // segurou o segundo — devolve a compra original (idempotência).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const original = await prisma.focusMinutesPurchase.findUnique({
          where: { userId_requestId: { userId, requestId } },
        });
        if (original) {
          const stats = await prisma.userStats.findUnique({
            where: { userId },
            select: { totalCoins: true },
          });
          return NextResponse.json({
            minutes: original.minutes,
            grantedAt: original.createdAt.toISOString(),
            coinsRemaining: stats?.totalCoins ?? 0,
          });
        }
      }

      throw error;
    }
  } catch (error) {
    console.error("Error purchasing focus minutes:", error);
    return NextResponse.json({ error: "Failed to purchase focus minutes" }, { status: 500 });
  }
}
