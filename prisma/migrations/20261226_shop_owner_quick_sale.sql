-- Additive migration (Step 1 of 2): SHOP_OWNER & SUPER_ADMIN enum values,
-- private purchasePrice, walk-in QuickSale billing, and RepairPayment history.
-- Zero destructive changes. Does NOT auto-promote legacy ADMIN accounts.
--
-- Hardening included:
--   1. Persistent UNIQUE idempotencyKey on QuickSale & RepairPayment
--   2. ON DELETE RESTRICT on financial FKs to preserve accounting history
--   3. CHECK constraints preventing negative prices, amounts, and zero/negative qty

ALTER TYPE "RoleType" ADD VALUE IF NOT EXISTS 'SHOP_OWNER';
ALTER TYPE "RoleType" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "purchasePrice" DECIMAL(12, 2);

ALTER TABLE "Product"
  DROP CONSTRAINT IF EXISTS "Product_purchasePrice_nonneg_chk",
  ADD CONSTRAINT "Product_purchasePrice_nonneg_chk"
    CHECK ("purchasePrice" IS NULL OR "purchasePrice" >= 0);

ALTER TABLE "RepairBooking"
  ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'ONLINE',
  ADD COLUMN IF NOT EXISTS "advancePaid" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "balancePaid" DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMP(3);

ALTER TABLE "RepairBooking"
  DROP CONSTRAINT IF EXISTS "RepairBooking_payments_nonneg_chk",
  ADD CONSTRAINT "RepairBooking_payments_nonneg_chk"
    CHECK ("advancePaid" >= 0 AND "balancePaid" >= 0);

CREATE TABLE IF NOT EXISTS "RepairPayment" (
  "id" TEXT NOT NULL,
  "repairBookingId" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "amount" DECIMAL(12, 2) NOT NULL CHECK ("amount" > 0),
  "method" TEXT NOT NULL CHECK ("method" IN ('CASH', 'UPI', 'CARD_AT_STORE')),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('ADVANCE', 'BALANCE', 'REFUND')),
  "note" TEXT,
  "recordedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "RepairPayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "RepairPayment_repairBookingId_fkey"
    FOREIGN KEY ("repairBookingId") REFERENCES "RepairBooking"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "RepairPayment_idempotencyKey_key"
  ON "RepairPayment"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "RepairPayment_repairBookingId_createdAt_idx"
  ON "RepairPayment"("repairBookingId", "createdAt");

CREATE TABLE IF NOT EXISTS "QuickSale" (
  "id" TEXT NOT NULL,
  "billNumber" TEXT NOT NULL,
  "idempotencyKey" TEXT,
  "customerName" TEXT,
  "customerPhone" TEXT,
  "paymentMethod" TEXT NOT NULL CHECK ("paymentMethod" IN ('CASH', 'UPI', 'CARD_AT_STORE')),
  "subtotal" DECIMAL(12, 2) NOT NULL CHECK ("subtotal" >= 0),
  "discount" DECIMAL(12, 2) NOT NULL DEFAULT 0 CHECK ("discount" >= 0),
  "totalAmount" DECIMAL(12, 2) NOT NULL CHECK ("totalAmount" >= 0),
  "amountPaid" DECIMAL(12, 2) NOT NULL CHECK ("amountPaid" >= 0),
  "notes" TEXT,
  "soldById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuickSale_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "QuickSale_billNumber_key" ON "QuickSale"("billNumber");
CREATE UNIQUE INDEX IF NOT EXISTS "QuickSale_idempotencyKey_key" ON "QuickSale"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "QuickSale_createdAt_idx" ON "QuickSale"("createdAt");
CREATE INDEX IF NOT EXISTS "QuickSale_paymentMethod_idx" ON "QuickSale"("paymentMethod");

CREATE TABLE IF NOT EXISTS "QuickSaleItem" (
  "id" TEXT NOT NULL,
  "quickSaleId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL CHECK ("quantity" > 0),
  "unitPrice" DECIMAL(12, 2) NOT NULL CHECK ("unitPrice" >= 0),
  "purchasePriceSnapshot" DECIMAL(12, 2) CHECK ("purchasePriceSnapshot" IS NULL OR "purchasePriceSnapshot" >= 0),
  "totalPrice" DECIMAL(12, 2) NOT NULL CHECK ("totalPrice" >= 0),
  CONSTRAINT "QuickSaleItem_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QuickSaleItem_quickSaleId_fkey"
    FOREIGN KEY ("quickSaleId") REFERENCES "QuickSale"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "QuickSaleItem_quickSaleId_idx" ON "QuickSaleItem"("quickSaleId");
CREATE INDEX IF NOT EXISTS "QuickSaleItem_productId_idx" ON "QuickSaleItem"("productId");
