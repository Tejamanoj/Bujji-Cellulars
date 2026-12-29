-- Additive migration: Repair payment lifecycle, work/warranty details,
-- online UPI proof & store collection tracking.
-- Zero destructive changes. Safe for staging test before production approval.

ALTER TABLE "RepairBooking"
  ADD COLUMN IF NOT EXISTS "expectedCompletionDate" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "workPerformed" TEXT,
  ADD COLUMN IF NOT EXISTS "warrantyInfo" TEXT,
  ADD COLUMN IF NOT EXISTS "rejectionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "partsCost" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "serviceCharge" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "extraCharge" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "discountAmount" DECIMAL(12, 2),
  ADD COLUMN IF NOT EXISTS "paymentRequested" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "paymentRequestedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paymentPreference" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS "upiReference" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentProofUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "paymentSubmittedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "paymentRejectionReason" TEXT,
  ADD COLUMN IF NOT EXISTS "collectedAt" TIMESTAMP(3);

ALTER TABLE "RepairPayment"
  ADD COLUMN IF NOT EXISTS "paymentLocation" TEXT NOT NULL DEFAULT 'AT_STORE',
  ADD COLUMN IF NOT EXISTS "upiReference" TEXT,
  ADD COLUMN IF NOT EXISTS "proofUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "receiptNumber" TEXT;

ALTER TABLE "RepairPayment"
  DROP CONSTRAINT IF EXISTS "RepairPayment_method_check",
  ADD CONSTRAINT "RepairPayment_method_check"
    CHECK ("method" IN ('CASH', 'UPI', 'CARD_AT_STORE', 'OTHER'));
