-- Bujji Cellulars: Payment System, COD & Social Media Settings Migration
-- Verified 100% additive & non-destructive (no DROP, TRUNCATE, DELETE, or ALTER COLUMN).

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'CASH_ON_DELIVERY';

-- AlterEnum
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'AWAITING_PAYMENT';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'UNDER_INVESTIGATION';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'REFUND_REQUIRED';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'COD_PENDING';
ALTER TYPE "PaymentStatus" ADD VALUE IF NOT EXISTS 'CASH_COLLECTED';

-- AlterTable: Order
ALTER TABLE "Order" ADD COLUMN IF NOT EXISTS "codFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "paymentUpiId" TEXT,
ADD COLUMN IF NOT EXISTS "paymentUpiName" TEXT;

-- AlterTable: Payment
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "history" JSONB,
ADD COLUMN IF NOT EXISTS "refundAmount" DECIMAL(12,2),
ADD COLUMN IF NOT EXISTS "refundReason" TEXT,
ADD COLUMN IF NOT EXISTS "refundReference" TEXT,
ADD COLUMN IF NOT EXISTS "refundedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "refundedById" TEXT,
ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
ADD COLUMN IF NOT EXISTS "submittedAt" TIMESTAMP(3);

-- AlterTable: StoreSettings (COD fee defaults to ₹0; eligible locations default to NULL = restricted until configured)
ALTER TABLE "StoreSettings" ADD COLUMN IF NOT EXISTS "codEligibleLocations" TEXT,
ADD COLUMN IF NOT EXISTS "codEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "codFee" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "facebookEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "facebookUrl" TEXT,
ADD COLUMN IF NOT EXISTS "instagramEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "instagramUrl" TEXT,
ADD COLUMN IF NOT EXISTS "maxCodAmount" DECIMAL(12,2) NOT NULL DEFAULT 25000,
ADD COLUMN IF NOT EXISTS "paymentInstructions" TEXT,
ADD COLUMN IF NOT EXISTS "upiEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "youtubeEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "youtubeUrl" TEXT;

-- Database-level uniqueness for normalized non-rejected UTR / transaction references
CREATE UNIQUE INDEX IF NOT EXISTS "Payment_active_upiReference_key"
  ON "Payment" ("upiReference")
  WHERE "upiReference" IS NOT NULL AND "status" <> 'REJECTED';
