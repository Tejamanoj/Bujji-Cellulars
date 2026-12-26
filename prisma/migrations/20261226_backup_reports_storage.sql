-- Additive migration: Backup runs, Storage alert states, and Media/Backup retention settings
-- Zero destructive changes. Safe for staging test before production approval.

ALTER TABLE "StoreSettings"
  ADD COLUMN IF NOT EXISTS "paymentScreenshotRetentionDays" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS "repairPhotoRetentionDays" INTEGER NOT NULL DEFAULT 180,
  ADD COLUMN IF NOT EXISTS "backupRetentionDailyDays" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "backupRetentionMonthlyMonths" INTEGER NOT NULL DEFAULT 12;

CREATE TABLE IF NOT EXISTS "BackupRun" (
  "id" TEXT NOT NULL,
  "triggerType" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "retentionTier" TEXT NOT NULL DEFAULT 'DAILY',
  "storageProvider" TEXT NOT NULL DEFAULT 'GOOGLE_DRIVE',
  "externalFileId" TEXT,
  "fileName" TEXT,
  "sizeBytes" INTEGER,
  "checksumSha256" TEXT,
  "encryptionAlg" TEXT NOT NULL DEFAULT 'AES-256-GCM',
  "verifiedRestore" BOOLEAN NOT NULL DEFAULT false,
  "errorMessage" TEXT,
  "triggeredById" TEXT,
  "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  CONSTRAINT "BackupRun_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "BackupRun_status_startedAt_idx" ON "BackupRun"("status", "startedAt");
CREATE INDEX IF NOT EXISTS "BackupRun_retentionTier_startedAt_idx" ON "BackupRun"("retentionTier", "startedAt");

CREATE TABLE IF NOT EXISTS "StorageAlertState" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "thresholdPercent" INTEGER NOT NULL,
  "lastUsedBytes" BIGINT NOT NULL,
  "limitBytes" BIGINT NOT NULL,
  "alertedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "StorageAlertState_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "StorageAlertState_provider_thresholdPercent_key"
  ON "StorageAlertState"("provider", "thresholdPercent");
