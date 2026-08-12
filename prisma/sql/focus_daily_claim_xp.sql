-- =============================================================
-- Modo Foco (iOS) — Lu Viva Fase 3: o dia honrado passa a creditar XP.
-- Adiciona FocusDailyClaim.xpAwarded (XP recomposto e creditado pelo servidor),
-- espelhando coinsAwarded. Aditivo e idempotente: a tabela já existe em prod com
-- dados — ADD COLUMN IF NOT EXISTS preserva as linhas (xpAwarded = 0 nas antigas).
-- Aplicar:  psql "$DATABASE_URL" -f prisma/sql/focus_daily_claim_xp.sql
-- =============================================================
BEGIN;

ALTER TABLE "FocusDailyClaim"
  ADD COLUMN IF NOT EXISTS "xpAwarded" INTEGER NOT NULL DEFAULT 0;

COMMIT;
