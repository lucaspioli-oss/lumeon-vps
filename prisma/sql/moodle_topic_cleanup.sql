-- =============================================================
-- B1.x — Limpeza dos StudyTopic de origem Moodle (cursos já importados)
--
-- Decisão #1 do plano: os tópicos-checklist Moodle dos cursos já importados são
-- removidos na migração (o conteúdo passa a viver em CourseMaterial/CourseActivity).
--
-- ⚠️⚠️ DESTRUTIVO em produção. Por padrão este script é DRY-RUN: roda dentro de uma
--   transação que termina em ROLLBACK e só IMPRIME o que seria removido. Para aplicar
--   DE VERDADE, troque o `ROLLBACK;` final por `COMMIT;` — e só com OK explícito do Lucas.
--
-- Alvo: StudyTopic com "moodleModuleId" IS NOT NULL (origem Moodle). Tópicos MANUAIS
--   (moodleModuleId NULL) NÃO são tocados.
-- Cascata: StudyReview desses tópicos é apagada (FK onDelete: Cascade);
--   StudySession.topicId desses tópicos vira NULL (FK onDelete: SetNull) — sessões preservadas.
--
-- Rodar:  psql "$DATABASE_URL" -f prisma/sql/moodle_topic_cleanup.sql
-- =============================================================

BEGIN;

\echo '— Prévia (DRY-RUN, nada será persistido enquanto o final for ROLLBACK) —'

SELECT count(*) AS topics_moodle_a_remover
  FROM "StudyTopic"
  WHERE "moodleModuleId" IS NOT NULL;

SELECT count(*) AS reviews_que_serao_apagadas
  FROM "StudyReview" r
  JOIN "StudyTopic" t ON t."id" = r."topicId"
  WHERE t."moodleModuleId" IS NOT NULL;

SELECT count(*) AS sessions_que_serao_desvinculadas
  FROM "StudySession" s
  JOIN "StudyTopic" t ON t."id" = s."topicId"
  WHERE t."moodleModuleId" IS NOT NULL;

DELETE FROM "StudyTopic" WHERE "moodleModuleId" IS NOT NULL;

\echo '— Fim do DRY-RUN. Para aplicar, troque ROLLBACK por COMMIT abaixo. —'
ROLLBACK;
-- COMMIT;  -- ⬅️ descomente ESTA e remova o ROLLBACK acima para aplicar de verdade (com OK do Lucas).
