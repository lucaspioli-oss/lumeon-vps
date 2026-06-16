-- =============================================================
-- Moodle "Opt-in de prazos" — Setup Fase 1
-- Materialização de entregas/provas vira OPT-IN (item 6): o aluno seleciona e a
-- atividade vira Event/Task + alertas push agendados. Para isso:
--   • Event/Task ganham (sourceType, sourceId, sourceUrl) — espelham o Reminder —
--     com unique (userId, sourceType, sourceId) p/ idempotência (upsert, sem duplicar).
--   • StudyPlan ganha moodleConnectionId (plano de faculdade criado pelo bootstrap).
--   • Nova tabela ActivityAlert: fonte da verdade DURÁVEL dos offsets escolhidos +
--     base do cron de disparo (Fase 2). Cascade pela CourseActivity ⇒ cancelamento grátis.
--
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- NÃO destrutivo (só ADD/CREATE ... IF NOT EXISTS). NÃO mexe nos Reminder existentes.
-- Aplicar em produção via:  psql "$DATABASE_URL" -f prisma/sql/moodle_optin_setup.sql
--
-- ⚠️ Pré-condição: schema.prisma em paridade (Event/Task source*, StudyPlan.moodle-
--    ConnectionId, model ActivityAlert + relação em CourseActivity) e `prisma generate`
--    rodado p/ os tipos TS existirem. Mesmos nomes de coluna/constraint p/ um futuro
--    `db push` não detectar drift.
--
-- Nota sobre NULL: no Postgres NULLs são DISTINTOS numa unique, então a unique
-- (userId, sourceType, sourceId) permite N linhas manuais (source* NULL) — idêntico
-- ao comportamento já usado no Reminder.
-- =============================================================

BEGIN;

-- ---- Event: origem externa (Moodle opt-in) --------------------------
ALTER TABLE "Event"
  ADD COLUMN IF NOT EXISTS "sourceType" TEXT,  -- ex: "moodle_activity:assignment" | "moodle_activity:quiz"
  ADD COLUMN IF NOT EXISTS "sourceId"   TEXT,  -- ex: "{connectionId}:{moodleInstanceId}"
  ADD COLUMN IF NOT EXISTS "sourceUrl"  TEXT;  -- deeplink pro item original no Moodle

CREATE UNIQUE INDEX IF NOT EXISTS "Event_userId_sourceType_sourceId_key"
  ON "Event"("userId", "sourceType", "sourceId");

-- ---- Task: origem externa (Moodle opt-in) ---------------------------
ALTER TABLE "Task"
  ADD COLUMN IF NOT EXISTS "sourceType" TEXT,
  ADD COLUMN IF NOT EXISTS "sourceId"   TEXT,
  ADD COLUMN IF NOT EXISTS "sourceUrl"  TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Task_userId_sourceType_sourceId_key"
  ON "Task"("userId", "sourceType", "sourceId");

-- ---- StudyPlan: vínculo com a conexão Moodle (plano de faculdade) ----
ALTER TABLE "StudyPlan"
  ADD COLUMN IF NOT EXISTS "moodleConnectionId" TEXT;

CREATE INDEX IF NOT EXISTS "StudyPlan_moodleConnectionId_idx"
  ON "StudyPlan"("moodleConnectionId");

-- ---- ActivityAlert: alertas push agendados (durável) ----------------
CREATE TABLE IF NOT EXISTS "ActivityAlert" (
  "id"            TEXT NOT NULL,
  "activityId"    TEXT NOT NULL,
  "userId"        TEXT NOT NULL,                -- denormalizado p/ o worker (Fase 2)
  "offsetMinutes" INTEGER NOT NULL,             -- 60|300|1440|10080 (1h|5h|1 dia|1 semana)
  "scheduledFor"  TIMESTAMP(3) NOT NULL,        -- dueDate - offset
  "sentAt"        TIMESTAMP(3),                 -- null = pendente
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL, -- @updatedAt: app-managed (sem default, p/ paridade c/ Prisma)
  CONSTRAINT "ActivityAlert_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ActivityAlert_activityId_fkey"
    FOREIGN KEY ("activityId") REFERENCES "CourseActivity"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Idempotência: 1 alerta por offset por atividade (reenviar a mesma config faz upsert).
CREATE UNIQUE INDEX IF NOT EXISTS "ActivityAlert_activityId_offsetMinutes_key"
  ON "ActivityAlert"("activityId", "offsetMinutes");
-- Drain do worker (Fase 2): pendentes já vencidos.
CREATE INDEX IF NOT EXISTS "ActivityAlert_sentAt_scheduledFor_idx"
  ON "ActivityAlert"("sentAt", "scheduledFor");
CREATE INDEX IF NOT EXISTS "ActivityAlert_userId_idx"
  ON "ActivityAlert"("userId");

COMMIT;
