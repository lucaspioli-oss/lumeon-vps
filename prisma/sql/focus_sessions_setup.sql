-- =============================================================
-- Modo Foco (iOS) — sessões de foco cumprido (tempo de relógio)
-- Fonte de verdade multi-device do tempo total que evolui o Lu.
-- O device continua medindo (a Apple isola o uso real); o ACÚMULO
-- vive aqui e é somado entre todos os devices do usuário (por userId).
-- Total/daily são derivados ON-THE-FLY (SUM + GROUP BY day), espelhando
-- WorkSession — sem rollup materializado, sem risco de drift.
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/focus_sessions_setup.sql
-- =============================================================

BEGIN;

-- ---- TABLE: FocusSession ----
-- Registro CRU de trechos de foco. Sem débito (diferente de
-- FocusMinutesPurchase): aqui não há coin em risco — inflar o Lu é cosmético.
CREATE TABLE IF NOT EXISTS "FocusSession" (
    "id"        TEXT NOT NULL,
    "userId"    TEXT NOT NULL,
    "minutes"   INTEGER NOT NULL,
    "day"       TEXT NOT NULL,              -- "yyyy-MM-dd" local do device (NÃO reinterpretar em UTC)
    "requestId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FocusSession_pkey" PRIMARY KEY ("id")
);

-- Idempotência: unique COMPOSTO (userId, requestId) — não global, para
-- evitar leak/queima de requestId entre usuários. Replay devolve 200.
CREATE UNIQUE INDEX IF NOT EXISTS "FocusSession_userId_requestId_key"
  ON "FocusSession"("userId", "requestId");

-- Serve o SUM(total) por userId (prefixo) e o daily (range de day) na leitura.
CREATE INDEX IF NOT EXISTS "FocusSession_userId_day_idx"
  ON "FocusSession"("userId", "day");

-- FK com ON DELETE CASCADE (mesmo padrão de FocusMinutesPurchase)
DO $$ BEGIN
  ALTER TABLE "FocusSession"
    ADD CONSTRAINT "FocusSession_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;
