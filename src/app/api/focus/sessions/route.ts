/**
 * POST /api/focus/sessions
 *
 * Modo Foco (iOS): registra um TRECHO de foco cumprido (tempo de relógio entre
 * ativar e desativar o foco). O device mede (a Apple isola o uso real); o
 * ACÚMULO vive aqui e é somado entre todos os devices do usuário (por userId) —
 * é isso que evolui o Lu. Offline-first: o app grava local na hora e uma outbox
 * reenvia o que falhou; só remove da fila ao receber 2xx.
 *
 * NÃO confundir com /shop/purchase-minutes (debita coins). Aqui não há débito
 * nem valor em risco — inflar o Lu é cosmético. Anti-fraude = rate-limit básico.
 *
 * Body: { minutes: int>0, day: "yyyy-MM-dd" (local do device), requestId: string }
 * 200:  { totalMinutes, daily, stage } — mesmo shape de GET /api/focus/summary.
 *
 * Erros (o app mantém na outbox e reenvia):
 *   400 body genuinamente inválido (app bugado) · 401 sem sessão · 429 rate-limit
 *
 * Idempotência: requestId reenviado (outbox) NÃO soma de novo — devolve 200 com
 * o agregado atual. NUNCA 409 (prenderia o trecho na fila). Unique composto
 * (userId, requestId) em FocusSession; colisão P2002 = replay confirmado.
 */

import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { getFocusSummary } from "@/lib/focus-summary";
import { requireActivePlan } from "@/lib/require-plan";

const DAY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export async function POST(request: NextRequest) {
  try {
    const result = await requireActivePlan();
    if (result.blocked) return result.response;
    const session = result.session;
    const userId = session.user.id;

    // Generoso: reabrir o foco + drenar a outbox manda vários trechos pequenos.
    const rl = rateLimit(`focus-sessions:${userId}`, 60, 60_000);
    if (!rl.success) {
      return NextResponse.json({ error: "Muitas tentativas. Aguarde um instante." }, { status: 429 });
    }

    let body: { minutes?: unknown; day?: unknown; requestId?: unknown };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    const { minutes, day, requestId } = body;

    // 400 só pra body genuinamente quebrado (app bugado). O app sempre manda
    // body bem-formado, então na prática isto não dispara.
    if (typeof minutes !== "number" || !Number.isInteger(minutes) || minutes <= 0) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }
    if (typeof day !== "string" || !DAY_REGEX.test(day)) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }
    // Validação leniente do requestId (string não-vazia ≤64) — evita poison-pill:
    // um 400 aqui prenderia o trecho na outbox. O app gera UUID v4.
    if (typeof requestId !== "string" || requestId.length === 0 || requestId.length > 64) {
      return NextResponse.json({ error: "Requisição inválida" }, { status: 400 });
    }

    // Idempotência: replay da outbox devolve o agregado atual sem somar de novo.
    const existing = await prisma.focusSession.findUnique({
      where: { userId_requestId: { userId, requestId } },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(await getFocusSummary(userId));
    }

    try {
      await prisma.focusSession.create({
        data: { userId, minutes, day, requestId },
      });
    } catch (error) {
      // Race de dois POSTs idênticos simultâneos: o unique (userId, requestId)
      // segurou o segundo — é replay confirmado, devolve 2xx (idempotência).
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json(await getFocusSummary(userId));
      }
      throw error;
    }

    // Agregado atualizado (já reflete o trecho recém-inserido). O app hoje ignora
    // o corpo (otimismo local + relê no boot), mas devolvê-lo deixa pronto pra um
    // cliente futuro reconciliar sem um GET extra.
    return NextResponse.json(await getFocusSummary(userId));
  } catch (error) {
    console.error("Error recording focus session:", error);
    return NextResponse.json({ error: "Failed to record focus session" }, { status: 500 });
  }
}
