-- =============================================================
-- Moodle "Entregas/provas da ementa na aba de entregas" — Setup
-- Entregas (deadline) e provas (exam) extraídas da ementa (CourseScheduleItem,
-- source=syllabus_ai) passam a aparecer na lista activities[] do GET moodle-content
-- e a aceitar opt-in (Agenda/Tarefas/alertas push), mesmo sem assign/quiz no Moodle.
-- Para isso o ActivityAlert é generalizado: passa a referenciar EXATAMENTE UM alvo —
--   • "activityId"     → CourseActivity   (assign/quiz real; comportamento original)
--   • "scheduleItemId" → CourseScheduleItem (entrega/prova da ementa; NOVO)
-- O invariante "exatamente um" é de aplicação (sem CHECK, p/ não criar drift com
-- `prisma db push`, que não conhece constraints fora do schema.prisma).
--
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- NÃO destrutivo (DROP NOT NULL / ADD COLUMN / CREATE INDEX ... IF NOT EXISTS).
-- Aplicar em produção via:  psql "$DATABASE_URL" -f prisma/sql/moodle_syllabus_deadlines_setup.sql
--
-- ⚠️ Pré-condição: prisma/sql/moodle_optin_setup.sql (tabela ActivityAlert) e
--    prisma/sql/moodle_ai_setup.sql (tabela CourseScheduleItem) já aplicados, e o
--    schema.prisma em paridade (activityId opcional + scheduleItemId + unique
--    [scheduleItemId, offsetMinutes]) com `prisma generate` rodado.
--
-- Nota sobre NULL: no Postgres NULLs são DISTINTOS numa unique, então a unique
-- ("scheduleItemId", "offsetMinutes") não conflita entre os N alertas de atividades
-- reais (scheduleItemId NULL) — idêntico ao racional da unique original.
-- =============================================================

BEGIN;

-- ---- ActivityAlert: alvo passa a ser opcional entre atividade real e item da ementa ----
ALTER TABLE "ActivityAlert"
  ALTER COLUMN "activityId" DROP NOT NULL;

ALTER TABLE "ActivityAlert"
  ADD COLUMN IF NOT EXISTS "scheduleItemId" TEXT;  -- FK → CourseScheduleItem (entrega/prova da ementa)

-- FK com cascade: apagar o item da ementa (reanálise/material/disciplina) cancela os alertas.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'ActivityAlert_scheduleItemId_fkey'
  ) THEN
    ALTER TABLE "ActivityAlert"
      ADD CONSTRAINT "ActivityAlert_scheduleItemId_fkey"
      FOREIGN KEY ("scheduleItemId") REFERENCES "CourseScheduleItem"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Idempotência: 1 alerta por offset por item da ementa (reenviar a mesma config faz upsert).
CREATE UNIQUE INDEX IF NOT EXISTS "ActivityAlert_scheduleItemId_offsetMinutes_key"
  ON "ActivityAlert"("scheduleItemId", "offsetMinutes");

COMMIT;
