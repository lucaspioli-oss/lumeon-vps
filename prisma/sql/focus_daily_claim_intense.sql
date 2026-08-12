-- =============================================================
-- Modo Foco (iOS) — Lu Viva Fase 5: registra a intensidade do setup do dia honrado.
-- Adiciona FocusDailyClaim.intense (>= 2 rotinas habilitadas OU teto <= 1h, recomposto
-- server-side a partir dos sinais reportados, sanitizados). Aditivo e idempotente:
-- a tabela já existe em prod com dados — ADD COLUMN IF NOT EXISTS preserva as linhas
-- (intense = false nas antigas). NÃO afeta coins/XP/folga — é só registro autoritativo.
-- Aplicar:  psql "$DATABASE_URL" -f prisma/sql/focus_daily_claim_intense.sql
-- =============================================================
BEGIN;

ALTER TABLE "FocusDailyClaim"
  ADD COLUMN IF NOT EXISTS "intense" BOOLEAN NOT NULL DEFAULT false;

COMMIT;
