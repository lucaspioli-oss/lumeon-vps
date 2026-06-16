-- =============================================================
-- Moodle "Conteúdo estruturado" — Setup B2 (Etapa 2, IA + cronograma)
-- Cria CourseScheduleItem (+ enum ScheduleItemSource), adiciona o valor de enum
-- AiUsageType.moodle_doc_analyze e MoodleCourse.aiAnalyzedAt.
--
-- As colunas de IA do CourseMaterial (aiStatus/aiProcessedAt/aiSummary/aiDocType/
-- contentHash/timemodified) JÁ foram criadas no setup B1 (moodle_content_setup.sql) —
-- B2 só as PREENCHE, não há ADD COLUMN aqui.
--
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- NÃO destrutivo (só ADD/CREATE ... IF NOT EXISTS / guards).
-- Aplicar em produção via:  psql "$DATABASE_URL" -f prisma/sql/moodle_ai_setup.sql
--
-- ⚠️ Pré-condição: schema.prisma precisa ganhar o model CourseScheduleItem + enum
--    ScheduleItemSource + relações inversas, e `prisma generate` rodado para os tipos
--    TS existirem. Este SQL e o schema.prisma devem ficar em paridade (mesmos nomes
--    de coluna/constraint/enum) p/ um futuro `db push` não detectar drift.
-- =============================================================

-- ---- AiUsageType: novo tipo de uso (FORA de transação) --------------
-- ALTER TYPE ... ADD VALUE não pode usar o novo valor na MESMA transação; rodamos em
-- autocommit (sem BEGIN) e IF NOT EXISTS para ser idempotente.
ALTER TYPE "AiUsageType" ADD VALUE IF NOT EXISTS 'moodle_doc_analyze';

-- ---- Enum ScheduleItemSource (guard idempotente) --------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ScheduleItemSource') THEN
    CREATE TYPE "ScheduleItemSource" AS ENUM ('syllabus_ai', 'moodle');
  END IF;
END
$$;

BEGIN;

-- ---- CourseScheduleItem ---------------------------------------------
CREATE TABLE IF NOT EXISTS "CourseScheduleItem" (
  "id"               TEXT NOT NULL,
  "studySubjectId"   TEXT NOT NULL,
  "moodleCourseId"   INTEGER NOT NULL,
  "type"             TEXT NOT NULL,                 -- lecture|exam|deadline|holiday|other
  "title"            TEXT NOT NULL,
  "date"             TIMESTAMP(3) NOT NULL,         -- ISO 8601 (UTC)
  "endDate"          TIMESTAMP(3),
  "description"      TEXT,
  "source"           "ScheduleItemSource" NOT NULL DEFAULT 'syllabus_ai',
  "sourceMaterialId" TEXT,                          -- material de origem (syllabus_ai)
  "confidence"       DOUBLE PRECISION,              -- 0..1
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL, -- @updatedAt: app-managed (sem default, p/ paridade c/ Prisma)
  CONSTRAINT "CourseScheduleItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseScheduleItem_studySubjectId_fkey"
    FOREIGN KEY ("studySubjectId") REFERENCES "StudySubject"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CourseScheduleItem_sourceMaterialId_fkey"
    FOREIGN KEY ("sourceMaterialId") REFERENCES "CourseMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CourseScheduleItem_studySubjectId_idx"
  ON "CourseScheduleItem"("studySubjectId");
CREATE INDEX IF NOT EXISTS "CourseScheduleItem_sourceMaterialId_idx"
  ON "CourseScheduleItem"("sourceMaterialId");
CREATE INDEX IF NOT EXISTS "CourseScheduleItem_date_idx"
  ON "CourseScheduleItem"("date");

-- ---- MoodleCourse: timestamp do último drain de IA ------------------
ALTER TABLE "MoodleCourse"
  ADD COLUMN IF NOT EXISTS "aiAnalyzedAt" TIMESTAMP(3);

COMMIT;
