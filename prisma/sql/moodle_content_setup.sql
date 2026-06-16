-- =============================================================
-- Moodle "Conteúdo estruturado" — Setup B1 (Fase 1, sem IA)
-- Cria CourseMaterial + CourseActivity e estende MoodleCourse.
-- (CourseScheduleItem + colunas de IA ficam para B2.)
--
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- NÃO destrutivo (só ADD/CREATE ... IF NOT EXISTS).
-- Aplicar em produção via:  psql "$DATABASE_URL" -f prisma/sql/moodle_content_setup.sql
--
-- ⚠️ Pré-condição: schema.prisma precisa ganhar os models CourseMaterial/
--    CourseActivity + relações inversas em StudySubject e `prisma generate`
--    rodado para os tipos TS existirem. Este SQL e o schema.prisma devem ficar
--    em paridade (mesmos nomes de coluna/constraint) p/ um futuro `db push` não
--    detectar drift.
-- =============================================================

BEGIN;

-- ---- CourseMaterial -------------------------------------------------
CREATE TABLE IF NOT EXISTS "CourseMaterial" (
  "id"             TEXT NOT NULL,
  "studySubjectId" TEXT NOT NULL,
  "connectionId"   TEXT NOT NULL,
  "moodleCourseId" INTEGER NOT NULL,
  "moodleModuleId" TEXT NOT NULL,                 -- "cm{cmid}"
  "sourceKey"      TEXT NOT NULL,                 -- "cm{cmid}:{filepath}{filename}" | "cm{cmid}:self"
  "kind"           TEXT NOT NULL DEFAULT 'other', -- syllabus|slide|reading|link|other
  "title"          TEXT NOT NULL,
  "sectionName"    TEXT,
  "sectionPos"     INTEGER NOT NULL DEFAULT 0,
  "position"       INTEGER NOT NULL DEFAULT 0,
  "fileUrl"        TEXT,
  "fileName"       TEXT,
  "filePath"       TEXT,
  "mimeType"       TEXT,
  "fileSize"       INTEGER,
  "moodleUrl"      TEXT,
  "timemodified"   INTEGER,                       -- epoch s — detecção de alteração
  "contentHash"    TEXT,
  -- Colunas de IA (preenchidas em B2; default já deixa a tabela completa):
  "aiStatus"       TEXT NOT NULL DEFAULT 'pending', -- pending|done|skipped|error
  "aiProcessedAt"  TIMESTAMP(3),
  "aiSummary"      TEXT,
  "aiDocType"      TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"      TIMESTAMP(3) NOT NULL, -- @updatedAt: app-managed (sem default, p/ paridade c/ Prisma)
  CONSTRAINT "CourseMaterial_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseMaterial_studySubjectId_fkey"
    FOREIGN KEY ("studySubjectId") REFERENCES "StudySubject"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Dedup idempotente do resync: sourceKey é NÃO-NULA (evita o furo de NULL distinto
-- do Postgres quando se usa fileName nullable na unique).
CREATE UNIQUE INDEX IF NOT EXISTS "CourseMaterial_studySubjectId_sourceKey_key"
  ON "CourseMaterial"("studySubjectId", "sourceKey");
CREATE INDEX IF NOT EXISTS "CourseMaterial_studySubjectId_idx"
  ON "CourseMaterial"("studySubjectId");
CREATE INDEX IF NOT EXISTS "CourseMaterial_aiStatus_idx"
  ON "CourseMaterial"("aiStatus");

-- ---- CourseActivity -------------------------------------------------
CREATE TABLE IF NOT EXISTS "CourseActivity" (
  "id"               TEXT NOT NULL,
  "studySubjectId"   TEXT NOT NULL,
  "connectionId"     TEXT NOT NULL,
  "moodleCourseId"   INTEGER NOT NULL,
  "moodleModuleId"   TEXT NOT NULL,                -- "cm{cmid}"
  "moodleInstanceId" INTEGER NOT NULL,             -- assign.id/quiz.id (== module.instance)
  "type"             TEXT NOT NULL,                -- assignment|quiz
  "title"            TEXT NOT NULL,
  "description"      TEXT,                         -- enunciado (intro) — preenchido no enrich (B2); null em B1
  "openDate"         TIMESTAMP(3),
  "dueDate"          TIMESTAMP(3),
  "closeDate"        TIMESTAMP(3),
  "moodleUrl"        TEXT,
  "submissionStatus" TEXT,                         -- null na Fase 1
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL, -- @updatedAt: app-managed (sem default, p/ paridade c/ Prisma)
  CONSTRAINT "CourseActivity_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseActivity_studySubjectId_fkey"
    FOREIGN KEY ("studySubjectId") REFERENCES "StudySubject"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- moodleInstanceId é estável entre syncs → chave de dedup do resync.
CREATE UNIQUE INDEX IF NOT EXISTS "CourseActivity_studySubjectId_type_moodleInstanceId_key"
  ON "CourseActivity"("studySubjectId", "type", "moodleInstanceId");
CREATE INDEX IF NOT EXISTS "CourseActivity_studySubjectId_idx"
  ON "CourseActivity"("studySubjectId");
CREATE INDEX IF NOT EXISTS "CourseActivity_dueDate_idx"
  ON "CourseActivity"("dueDate");

-- ---- MoodleCourse: status da estruturação de conteúdo ---------------
ALTER TABLE "MoodleCourse"
  ADD COLUMN IF NOT EXISTS "contentSyncStatus" TEXT,          -- structuring|ready|partial|error
  ADD COLUMN IF NOT EXISTS "contentSyncedAt"   TIMESTAMP(3);

COMMIT;
