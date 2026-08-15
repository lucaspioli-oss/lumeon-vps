-- Wearables (Whoop/Polar) + camada de sinais — 100% ADITIVO.
-- Gerado por: prisma migrate diff --from-schema-datasource --to-schema-datamodel --script
--
-- O deploy NÃO roda db push sozinho (drift já causou P2022 aqui). Aplicar ANTES de
-- subir o código:
--   psql "$DATABASE_URL" --single-transaction -f prisma/sql/wearables_signals_setup.sql

-- AlterTable
ALTER TABLE "CardioSession" ADD COLUMN     "externalId" TEXT;

-- CreateTable
CREATE TABLE "WearableIntegration" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "externalUserId" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "tokenExpiry" TIMESTAMP(3),
    "scope" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "firstName" TEXT,
    "lastName" TEXT,
    "profileImageUrl" TEXT,
    "webhookSecret" TEXT,
    "lastSyncAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WearableIntegration_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DailySignal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "signal" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DailySignal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WearableIntegration_userId_idx" ON "WearableIntegration"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "WearableIntegration_userId_provider_key" ON "WearableIntegration"("userId", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "WearableIntegration_provider_externalUserId_key" ON "WearableIntegration"("provider", "externalUserId");

-- CreateIndex
CREATE INDEX "DailySignal_userId_signal_date_idx" ON "DailySignal"("userId", "signal", "date");

-- CreateIndex
CREATE UNIQUE INDEX "DailySignal_userId_date_signal_key" ON "DailySignal"("userId", "date", "signal");

-- CreateIndex
CREATE INDEX "CardioSession_userId_startedAt_idx" ON "CardioSession"("userId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "CardioSession_source_externalId_key" ON "CardioSession"("source", "externalId");

-- AddForeignKey
ALTER TABLE "WearableIntegration" ADD CONSTRAINT "WearableIntegration_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DailySignal" ADD CONSTRAINT "DailySignal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill da transição: o `externalId` genérico passa a valer para todas as fontes, e o
-- `stravaActivityId` continua populado em paralelo para não quebrar o app em campo.
UPDATE "CardioSession"
   SET "externalId" = "stravaActivityId"
 WHERE source = 'strava'
   AND "externalId" IS NULL
   AND "stravaActivityId" IS NOT NULL;
