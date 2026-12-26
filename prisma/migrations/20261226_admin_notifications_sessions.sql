-- Bujji Cellulars: Admin Notifications, Web Push & Server-Side Session Timeout Migration
-- 100% additive & non-destructive (zero DROP, TRUNCATE, DELETE, or ALTER COLUMN).

ALTER TABLE "User"
  ADD COLUMN IF NOT EXISTS "notificationPreferences" JSONB;

ALTER TABLE "StoreSettings"
  ADD COLUMN IF NOT EXISTS "adminSessionTimeoutMinutes" INTEGER NOT NULL DEFAULT 30;

CREATE TABLE IF NOT EXISTS "AdminSession" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "jti" TEXT NOT NULL,
  "sessionVersion" INTEGER NOT NULL,
  "deviceLabel" TEXT,
  "userAgent" TEXT,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminSession_jti_key" ON "AdminSession"("jti");
CREATE INDEX IF NOT EXISTS "AdminSession_userId_revokedAt_idx" ON "AdminSession"("userId", "revokedAt");
CREATE INDEX IF NOT EXISTS "AdminSession_expiresAt_idx" ON "AdminSession"("expiresAt");

CREATE TABLE IF NOT EXISTS "AdminNotification" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "genericTitle" TEXT NOT NULL,
  "genericBody" TEXT NOT NULL,
  "referenceId" TEXT,
  "targetUrl" TEXT NOT NULL DEFAULT '/admin/dashboard',
  "dedupeKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminNotification_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminNotification_dedupeKey_key" ON "AdminNotification"("dedupeKey");
CREATE INDEX IF NOT EXISTS "AdminNotification_category_createdAt_idx" ON "AdminNotification"("category", "createdAt");
CREATE INDEX IF NOT EXISTS "AdminNotification_createdAt_idx" ON "AdminNotification"("createdAt");

CREATE TABLE IF NOT EXISTS "AdminNotificationRead" (
  "id" TEXT NOT NULL,
  "notificationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "isDismissed" BOOLEAN NOT NULL DEFAULT false,
  "readAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdminNotificationRead_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminNotificationRead_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "AdminNotification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "AdminNotificationRead_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminNotificationRead_notificationId_userId_key" ON "AdminNotificationRead"("notificationId", "userId");
CREATE INDEX IF NOT EXISTS "AdminNotificationRead_userId_isDismissed_idx" ON "AdminNotificationRead"("userId", "isDismissed");

CREATE TABLE IF NOT EXISTS "AdminPushSubscription" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh" TEXT NOT NULL,
  "auth" TEXT NOT NULL,
  "deviceLabel" TEXT,
  "userAgent" TEXT,
  "allowGenericWhenLoggedOut" BOOLEAN NOT NULL DEFAULT false,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "AdminPushSubscription_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AdminPushSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminPushSubscription_endpoint_key" ON "AdminPushSubscription"("endpoint");
CREATE INDEX IF NOT EXISTS "AdminPushSubscription_userId_isActive_idx" ON "AdminPushSubscription"("userId", "isActive");
