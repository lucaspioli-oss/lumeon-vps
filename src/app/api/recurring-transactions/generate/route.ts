import { NextResponse } from "next/server";
import type { RecurringTransaction } from "@prisma/client";
import { prisma } from "@/lib/db";
import { auth } from "@/lib/auth";
import { getServerDate } from "@/lib/server-date";
import {
  applyTransactionEffect,
  getDefaultBankAccountId,
} from "@/lib/finance-engine";
import { AsyncMutex } from "@/lib/rate-limiter";
import { requireActivePlan } from "@/lib/require-plan";

// Recuperação retroativa: gera ocorrências perdidas de no máximo N dias atrás.
const MAX_CATCHUP_DAYS = 370;
// Teto de ocorrências geradas por recorrência por execução — o restante é
// recuperado nas próximas chamadas, sem travar a request com centenas de inserts.
const MAX_OCCURRENCES = 60;

// Mutex por usuário — serializa gerações concorrentes (2 abas/dispositivos) para
// não duplicar lançamentos. Camada extra além da checagem de existência por data.
const userMutexes = new Map<string, AsyncMutex>();
function mutexFor(userId: string): AsyncMutex {
  let m = userMutexes.get(userId);
  if (!m) {
    m = new AsyncMutex();
    userMutexes.set(userId, m);
  }
  return m;
}

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type OccurrenceInput = Pick<
  RecurringTransaction,
  "frequency" | "dayOfMonth" | "weekDay" | "startDate" | "createdAt"
>;

/**
 * Calcula as datas de ocorrência (YYYY-MM-DD) de uma recorrência no intervalo
 * [fromISO, toISO] inclusive. A âncora (startDate ou data de criação) garante que
 * a cadência de biweekly/quarterly/yearly fique na fase correta. Dias 29-31 são
 * "clampeados" ao último dia do mês (ex: dia 31 vira 28/29 em fevereiro).
 */
function computeOccurrences(r: OccurrenceInput, fromISO: string, toISO: string): string[] {
  const out: string[] = [];
  const from = parseDate(fromISO);
  const to = parseDate(toISO);
  if (from > to) return out;

  const anchor = r.startDate
    ? parseDate(r.startDate)
    : new Date(r.createdAt.getFullYear(), r.createdAt.getMonth(), r.createdAt.getDate());

  let guard = 0;
  const GUARD_MAX = 5000;

  switch (r.frequency) {
    case "daily": {
      const d = new Date(Math.max(from.getTime(), anchor.getTime()));
      while (guard++ < GUARD_MAX && d <= to) {
        out.push(fmtDate(d));
        d.setDate(d.getDate() + 1);
      }
      break;
    }
    case "weekly":
    case "biweekly": {
      const stepDays = r.frequency === "weekly" ? 7 : 14;
      const d = new Date(anchor);
      // Alinha ao dia da semana configurado (se houver)
      if (r.weekDay != null) {
        const diff = (r.weekDay - d.getDay() + 7) % 7;
        d.setDate(d.getDate() + diff);
      }
      while (guard++ < GUARD_MAX && d <= to) {
        if (d >= from) out.push(fmtDate(d));
        d.setDate(d.getDate() + stepDays);
      }
      break;
    }
    case "monthly":
    case "quarterly": {
      const stepMonths = r.frequency === "quarterly" ? 3 : 1;
      let y = anchor.getFullYear();
      let mo = anchor.getMonth();
      while (guard++ < GUARD_MAX) {
        const lastDay = new Date(y, mo + 1, 0).getDate();
        const day = Math.min(r.dayOfMonth, lastDay);
        const occ = new Date(y, mo, day);
        if (occ > to) break;
        if (occ >= from) out.push(fmtDate(occ));
        mo += stepMonths;
        while (mo >= 12) {
          mo -= 12;
          y++;
        }
      }
      break;
    }
    case "yearly": {
      const refMonth = anchor.getMonth();
      let y = anchor.getFullYear();
      while (guard++ < GUARD_MAX) {
        const lastDay = new Date(y, refMonth + 1, 0).getDate();
        const day = Math.min(r.dayOfMonth, lastDay);
        const occ = new Date(y, refMonth, day);
        if (occ > to) break;
        if (occ >= from) out.push(fmtDate(occ));
        y++;
      }
      break;
    }
    default:
      break;
  }
  return out;
}

// POST /api/recurring-transactions/generate
// Gera todas as ocorrências pendentes (qualquer frequência) até hoje, recuperando
// períodos perdidos. Idempotente por (sourceRef, date) + mutex por usuário.
export async function POST() {
  try {
    const planCheck = await requireActivePlan();
    if (planCheck.blocked) return planCheck.response;
    const session = planCheck.session;
    const userId = session.user.id;

    const result = await mutexFor(userId).runExclusive(async () => {
      const todayISO = getServerDate();
      const floor = new Date();
      floor.setDate(floor.getDate() - MAX_CATCHUP_DAYS);
      const catchupFloorISO = fmtDate(floor);

      const recurrings = await prisma.recurringTransaction.findMany({
        where: { userId, active: true },
      });

      const defaultBankAccountId = await getDefaultBankAccountId(prisma, userId);

      let created = 0;
      for (const r of recurrings) {
        // Janela: do maior entre (startDate, hoje - MAX_CATCHUP_DAYS) até hoje.
        let fromISO = catchupFloorISO;
        if (r.startDate && r.startDate > fromISO) fromISO = r.startDate;

        let occurrences = computeOccurrences(r, fromISO, todayISO);
        if (r.endDate) occurrences = occurrences.filter((d) => d <= r.endDate!);
        if (occurrences.length === 0) continue;

        // Idempotência: pula ocorrências que já viraram transação (sourceRef + date).
        const existing = await prisma.transaction.findMany({
          where: {
            userId,
            sourceRef: r.id,
            date: { gte: occurrences[0], lte: occurrences[occurrences.length - 1] },
          },
          select: { date: true },
        });
        const existingDates = new Set(existing.map((e) => e.date));
        let pending = occurrences.filter((d) => !existingDates.has(d));
        if (pending.length > MAX_OCCURRENCES) pending = pending.slice(0, MAX_OCCURRENCES);
        if (pending.length === 0) continue;

        const bankAccountId = r.bankAccountId ?? defaultBankAccountId;

        for (const date of pending) {
          const didCreate = await prisma.$transaction(async (tx) => {
            // Dupla checagem dentro da transação (fecha janela de corrida).
            const dup = await tx.transaction.findFirst({
              where: { userId, sourceRef: r.id, date },
              select: { id: true },
            });
            if (dup) return false;

            await tx.transaction.create({
              data: {
                type: r.type,
                amount: r.amount,
                date,
                note: r.note,
                categoryId: r.categoryId,
                userId,
                bankAccountId,
                source: "recurring",
                sourceRef: r.id,
              },
            });

            if (bankAccountId && (r.type === "income" || r.type === "expense")) {
              await applyTransactionEffect(tx, {
                type: r.type as "income" | "expense",
                amount: r.amount,
                bankAccountId,
                toBankAccountId: null,
              });
            }
            return true;
          });
          if (didCreate) created++;
        }

        // Marca progresso (informativo — a idempotência real é por existência).
        await prisma.recurringTransaction.update({
          where: { id: r.id },
          data: { lastGenerated: todayISO },
        });
      }

      return created;
    });

    // Mutex ocupado (geração concorrente já em curso) → result null, tratado como 0.
    return NextResponse.json({ created: result ?? 0 });
  } catch (error) {
    console.error("Error generating recurring transactions:", error);
    return NextResponse.json({ error: "Failed to generate" }, { status: 500 });
  }
}
