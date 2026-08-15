/**
 * Writer único da camada de sinais.
 *
 * Todo mundo escreve por aqui — wearable, agregação do Lumeon e o que vier depois.
 * Duas garantias que o chamador não precisa implementar de novo:
 *
 *  1. Idempotência: `ON CONFLICT (userId, date, signal)` — reprocessar o mesmo
 *     webhook, ou o cron de reconciliação passar por cima do backfill, não duplica.
 *  2. Precedência de fonte: um sinal só é sobrescrito por fonte de prioridade igual
 *     ou maior (whoop > polar > lumeon). Sem isso, quem tem duas marcas vê o valor
 *     alternando a cada sync e a série vira ruído.
 */

import crypto from "crypto";
import { prisma } from "@/lib/db";
import {
  isSignalAllowedFromSource,
  type SignalName,
  type SignalSource,
} from "./vocabulary";

export interface SignalWrite {
  userId: string;
  /** "YYYY-MM-DD" no fuso do USUÁRIO. Ver a nota de fuso em vocabulary.ts. */
  date: string;
  signal: SignalName;
  value: number;
  source: SignalSource;
}

/** Espelha SOURCE_PRIORITY de vocabulary.ts dentro do SQL. */
const PRIORITY_SQL = `CASE %s WHEN 'whoop' THEN 3 WHEN 'polar' THEN 2 ELSE 1 END`;

const CHUNK_SIZE = 500;

/**
 * Grava (ou atualiza) sinais. Devolve quantas linhas foram de fato escritas —
 * writes barrados pela precedência não contam.
 */
export async function writeSignals(writes: SignalWrite[]): Promise<number> {
  const valid = writes.filter(
    (w) =>
      Number.isFinite(w.value) &&
      /^\d{4}-\d{2}-\d{2}$/.test(w.date) &&
      isSignalAllowedFromSource(w.signal, w.source)
  );

  if (valid.length === 0) return 0;

  // Dedup dentro do próprio lote (a última ocorrência vence), senão o Postgres
  // recusa: "ON CONFLICT DO UPDATE command cannot affect row a second time".
  const deduped = new Map<string, SignalWrite>();
  for (const w of valid) deduped.set(`${w.userId}|${w.date}|${w.signal}`, w);
  const rows = [...deduped.values()];

  let written = 0;

  for (let offset = 0; offset < rows.length; offset += CHUNK_SIZE) {
    const chunk = rows.slice(offset, offset + CHUNK_SIZE);

    const params: unknown[] = [];
    const tuples = chunk.map((w) => {
      const base = params.length;
      params.push(crypto.randomUUID(), w.userId, w.date, w.signal, w.value, w.source);
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, NOW(), NOW())`;
    });

    const sql = `
      INSERT INTO "DailySignal" (id, "userId", date, signal, value, source, "createdAt", "updatedAt")
      VALUES ${tuples.join(", ")}
      ON CONFLICT ("userId", date, signal) DO UPDATE
        SET value = EXCLUDED.value,
            source = EXCLUDED.source,
            "updatedAt" = NOW()
        WHERE ${PRIORITY_SQL.replace("%s", "EXCLUDED.source")}
           >= ${PRIORITY_SQL.replace("%s", '"DailySignal".source')}
    `;

    written += await prisma.$executeRawUnsafe(sql, ...params);
  }

  return written;
}
