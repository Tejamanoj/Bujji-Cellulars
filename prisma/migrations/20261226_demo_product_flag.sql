-- Additive migration: Demo product flag for safe temporary catalogue listings.
-- Zero destructive changes. Does not modify existing real products or records.

ALTER TABLE "Product"
  ADD COLUMN IF NOT EXISTS "isDemo" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Product_isDemo_isActive_idx"
  ON "Product"("isDemo", "isActive");
