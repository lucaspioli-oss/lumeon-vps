-- =============================================================
-- Modo Foco (iOS) — compra de minutos de acesso com coins
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/focus_minutes_setup.sql
-- Tabela canônica de pacotes: src/lib/focus-packages.ts
-- =============================================================

BEGIN;

-- ---- TABLE: FocusMinutesPurchase ----
-- Registro de débito (auditoria + idempotência). Sem estado de grant:
-- o tempo real corre no device (DeviceActivity).

CREATE TABLE IF NOT EXISTS "FocusMinutesPurchase" (
    "id"         TEXT NOT NULL,
    "userId"     TEXT NOT NULL,
    "packageId"  TEXT NOT NULL,
    "minutes"    INTEGER NOT NULL,
    "coinsSpent" INTEGER NOT NULL,
    "requestId"  TEXT NOT NULL,
    "createdAt"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FocusMinutesPurchase_pkey" PRIMARY KEY ("id")
);

-- Idempotência: unique COMPOSTO (userId, requestId) — não global, para
-- evitar leak/queima de requestId entre usuários.
CREATE UNIQUE INDEX IF NOT EXISTS "FocusMinutesPurchase_userId_requestId_key"
  ON "FocusMinutesPurchase"("userId", "requestId");

CREATE INDEX IF NOT EXISTS "FocusMinutesPurchase_userId_createdAt_idx"
  ON "FocusMinutesPurchase"("userId", "createdAt");

-- FK com ON DELETE CASCADE (mesmo padrão de UserStats/UserGift)
DO $$ BEGIN
  ALTER TABLE "FocusMinutesPurchase"
    ADD CONSTRAINT "FocusMinutesPurchase_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;
