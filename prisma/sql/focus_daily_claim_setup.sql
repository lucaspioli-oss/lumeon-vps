-- =============================================================
-- Modo Foco (iOS) — mesada diária da Lu (crédito de coins por dia qualificado)
-- A unidade de idempotência é o DIA (não um UUID por request): UNIQUE(userId, day).
-- O servidor recompõe o ganho a partir de FocusSession (mesma fonte do /focus/summary)
-- e IGNORA qualquer valor do cliente — a carteira (UserStats.totalCoins) é a autoridade.
-- Desistir não castiga o saldo: dia que não qualifica só não rende.
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/focus_daily_claim_setup.sql
-- =============================================================

BEGIN;

-- ---- TABLE: FocusDailyClaim ----
-- Registro do crédito da mesada (auditoria + idempotência por dia). O ganho
-- gravado em coinsAwarded é o autoritativo (recomposto pelo servidor); o replay
-- devolve ESTE número, não recomputa.
CREATE TABLE IF NOT EXISTS "FocusDailyClaim" (
    "id"           TEXT NOT NULL,
    "userId"       TEXT NOT NULL,
    "day"          TEXT NOT NULL,            -- "yyyy-MM-dd" local do device (NÃO reinterpretar em UTC)
    "coinsAwarded" INTEGER NOT NULL,         -- ganho recomposto e creditado pelo servidor
    "requestId"    TEXT NOT NULL,            -- == day; informativo/auditoria (NÃO é constraint)
    "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FocusDailyClaim_pkey" PRIMARY KEY ("id")
);

-- Idempotência por usuário+dia: uma mesada por dia. Reivindicar o mesmo dia 2x
-- credita 1x; o replay devolve 200 com o coinsAwarded gravado.
CREATE UNIQUE INDEX IF NOT EXISTS "FocusDailyClaim_userId_day_key"
  ON "FocusDailyClaim"("userId", "day");

-- Histórico/auditoria por usuário (mesmo padrão de FocusMinutesPurchase).
CREATE INDEX IF NOT EXISTS "FocusDailyClaim_userId_createdAt_idx"
  ON "FocusDailyClaim"("userId", "createdAt");

-- FK com ON DELETE CASCADE (mesmo padrão de FocusSession/FocusMinutesPurchase)
DO $$ BEGIN
  ALTER TABLE "FocusDailyClaim"
    ADD CONSTRAINT "FocusDailyClaim_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;
