-- 1. Criar tabela User
CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- 2. Criar índice único para email
CREATE UNIQUE INDEX IF NOT EXISTS "User_email_key" ON "User"("email");

-- 3. Inserir usuário demo
INSERT INTO "User" ("id", "email", "password", "name", "createdAt", "updatedAt")
VALUES ('demo-user', 'demo@lifequest.app', '$2a$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/X4.O2V7TvPj6UO.Iq', 'Demo User', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- 4. Adicionar coluna userId nas tabelas (se não existir)
ALTER TABLE "Habit" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "Day" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "Completion" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "UserStats" ADD COLUMN IF NOT EXISTS "userId" TEXT;
ALTER TABLE "Settings" ADD COLUMN IF NOT EXISTS "userId" TEXT;

-- 5. Atualizar registros existentes com userId do demo
UPDATE "Habit" SET "userId" = 'demo-user' WHERE "userId" IS NULL;
UPDATE "Day" SET "userId" = 'demo-user' WHERE "userId" IS NULL;
UPDATE "Completion" SET "userId" = 'demo-user' WHERE "userId" IS NULL;
UPDATE "UserStats" SET "userId" = 'demo-user' WHERE "userId" IS NULL OR "id" = 'main';
UPDATE "Settings" SET "userId" = 'demo-user' WHERE "userId" IS NULL OR "id" = 'main';

-- 6. Tornar userId NOT NULL
ALTER TABLE "Habit" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Day" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Completion" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "UserStats" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Settings" ALTER COLUMN "userId" SET NOT NULL;

-- 7. Adicionar foreign keys
ALTER TABLE "Habit" ADD CONSTRAINT "Habit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Day" ADD CONSTRAINT "Day_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Completion" ADD CONSTRAINT "Completion_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UserStats" ADD CONSTRAINT "UserStats_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Settings" ADD CONSTRAINT "Settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. Adicionar índices
CREATE INDEX IF NOT EXISTS "Habit_userId_idx" ON "Habit"("userId");
CREATE INDEX IF NOT EXISTS "Day_userId_idx" ON "Day"("userId");
CREATE INDEX IF NOT EXISTS "Completion_userId_idx" ON "Completion"("userId");

-- 9. Adicionar unique constraints
CREATE UNIQUE INDEX IF NOT EXISTS "Day_userId_date_key" ON "Day"("userId", "date");
CREATE UNIQUE INDEX IF NOT EXISTS "UserStats_userId_key" ON "UserStats"("userId");
CREATE UNIQUE INDEX IF NOT EXISTS "Settings_userId_key" ON "Settings"("userId");

-- 10. Remover unique antigo de Day (date only)
DROP INDEX IF EXISTS "Day_date_key";
