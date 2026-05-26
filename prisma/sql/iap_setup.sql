-- =============================================================
-- Apple In-App Purchase — Setup completo (Fase 1)
-- Idempotente: pode rodar múltiplas vezes sem efeito colateral.
-- Aplicar em produção via:  psql $DATABASE_URL -f prisma/sql/iap_setup.sql
-- =============================================================

BEGIN;

-- ---- User: novos campos IAP ----
ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "iapPlan"                   TEXT,
  ADD COLUMN IF NOT EXISTS "iapPlanStatus"             TEXT,
  ADD COLUMN IF NOT EXISTS "iapPlanExpiresAt"          TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "iapAutoRenewStatus"        BOOLEAN,
  ADD COLUMN IF NOT EXISTS "iapGracePeriodExpiresAt"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "iapOriginalTransactionId"  TEXT,
  ADD COLUMN IF NOT EXISTS "iapTransactionId"          TEXT,
  ADD COLUMN IF NOT EXISTS "iapEnvironment"            TEXT,
  ADD COLUMN IF NOT EXISTS "iapProductId"              TEXT,
  ADD COLUMN IF NOT EXISTS "iapLastNotificationAt"     TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "User_iapOriginalTransactionId_key"
  ON "User"("iapOriginalTransactionId");

CREATE INDEX IF NOT EXISTS "User_iapOriginalTransactionId_idx"
  ON "User"("iapOriginalTransactionId");

CREATE INDEX IF NOT EXISTS "User_iapPlanStatus_idx"
  ON "User"("iapPlanStatus");

-- ---- IapNotification ----
CREATE TABLE IF NOT EXISTS "IapNotification" (
  "id"                    TEXT NOT NULL,
  "notificationUUID"      TEXT NOT NULL,
  "notificationType"      TEXT NOT NULL,
  "subtype"               TEXT,
  "bundleId"              TEXT,
  "environment"           TEXT,
  "appAccountToken"       TEXT,
  "productId"             TEXT,
  "originalTransactionId" TEXT,
  "transactionId"         TEXT,
  "signedPayload"         TEXT NOT NULL,
  "decodedPayload"        JSONB NOT NULL,
  "signedDate"            TIMESTAMP(3),
  "receivedAt"            TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt"           TIMESTAMP(3),
  "processError"          TEXT,
  "userId"                TEXT,
  CONSTRAINT "IapNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "IapNotification_notificationUUID_key"
  ON "IapNotification"("notificationUUID");

CREATE INDEX IF NOT EXISTS "IapNotification_originalTransactionId_idx"
  ON "IapNotification"("originalTransactionId");

CREATE INDEX IF NOT EXISTS "IapNotification_notificationType_receivedAt_idx"
  ON "IapNotification"("notificationType","receivedAt");

CREATE INDEX IF NOT EXISTS "IapNotification_userId_idx"
  ON "IapNotification"("userId");

CREATE INDEX IF NOT EXISTS "IapNotification_processedAt_idx"
  ON "IapNotification"("processedAt");

-- FK condicional (Postgres não tem ADD CONSTRAINT IF NOT EXISTS)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'IapNotification_userId_fkey'
  ) THEN
    ALTER TABLE "IapNotification"
      ADD CONSTRAINT "IapNotification_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- ---- Patch Opção A: appAccountToken UUID v4 (ponte webhook→User) ----
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "iapAppAccountToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "User_iapAppAccountToken_key" ON "User"("iapAppAccountToken");
CREATE INDEX IF NOT EXISTS "User_iapAppAccountToken_idx" ON "User"("iapAppAccountToken");

COMMIT;
