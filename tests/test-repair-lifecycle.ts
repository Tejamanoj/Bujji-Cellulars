import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { adminRepairUpdateSchema } from "../src/lib/validations/schemas";

function run() {
  // 1. Validate adminRepairUpdateSchema supports repair lifecycle & payment actions
  const breakdownParsed = adminRepairUpdateSchema.parse({
    status: "READY_FOR_PICKUP",
    workPerformed: "Replaced OLED display and tested touch",
    warrantyInfo: "90 days display warranty",
    expectedCompletionDate: "2026-12-30",
    partsCost: 4200,
    serviceCharge: 800,
    extraCharge: 0,
    discountAmount: 200,
    finalCost: 4800,
    paymentAction: "REQUEST_PAYMENT",
  });
  assert.equal(breakdownParsed.paymentAction, "REQUEST_PAYMENT");
  assert.equal(breakdownParsed.finalCost, 4800);

  const verifyParsed = adminRepairUpdateSchema.parse({
    paymentAction: "VERIFY_ONLINE_UPI",
  });
  assert.equal(verifyParsed.paymentAction, "VERIFY_ONLINE_UPI");

  assert.throws(() =>
    adminRepairUpdateSchema.parse({
      status: "READY_FOR_PICKUP",
      partsCost: -100,
    })
  );

  // 2. Verify notification popup close-outside, Escape, and route-change handlers exist
  const customerAlerts = fs.readFileSync(
    path.join(process.cwd(), "src/components/customer/CustomerAlerts.tsx"),
    "utf8"
  );
  assert.match(customerAlerts, /e\.target === dialog\.current/);
  assert.match(customerAlerts, /dialog\.current\?\.close\(\)/);
  assert.match(customerAlerts, /\/repairs#my-repairs/);

  const adminBell = fs.readFileSync(
    path.join(process.cwd(), "src/components/admin/AdminNotificationBell.tsx"),
    "utf8"
  );
  assert.match(adminBell, /pointerdown/);
  assert.match(adminBell, /event\.key === "Escape"/);
  assert.match(adminBell, /containerRef\.current\.contains/);

  // 3. Verify customer repair APIs enforce session auth and private no-store caching
  const myRepairsApi = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/repairs/my/route.ts"),
    "utf8"
  );
  assert.match(myRepairsApi, /getSessionUser/);
  assert.match(myRepairsApi, /private, no-store/);
  assert.match(myRepairsApi, /status:\s*401/);

  const proofApi = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/repairs/[id]/payment-proof/route.ts"),
    "utf8"
  );
  assert.match(proofApi, /getSessionUser/);
  assert.match(proofApi, /\/api\/uploads\/asset\//);
  assert.match(proofApi, /PAY_AT_STORE/);
  assert.match(proofApi, /ONLINE_UPI/);

  // 4. Verify unified My Repairs UI (unpaid completed -> Pay Now, ongoing -> Repair Ongoing, expandable Repair History)
  const customerPortal = fs.readFileSync(
    path.join(process.cwd(), "src/components/repairs/CustomerMyRepairs.tsx"),
    "utf8"
  );
  assert.match(customerPortal, /My Repairs/);
  assert.match(customerPortal, /Payment Pending/);
  assert.match(customerPortal, /Pay Now/);
  assert.match(customerPortal, /Pay at Store/);
  assert.match(customerPortal, /Ongoing Repairs/);
  assert.match(customerPortal, /Repair Ongoing/);
  assert.match(customerPortal, /Repair History/);
  assert.match(customerPortal, /Copy UPI ID/);
  assert.match(customerPortal, /Copy Amount/);
  assert.match(customerPortal, /Download Receipt/);
  assert.doesNotMatch(customerPortal, /TIMELINE_STEPS/);
  assert.doesNotMatch(customerPortal, /Open UPI App/);

  const checkoutPage = fs.readFileSync(
    path.join(process.cwd(), "src/app/(store)/checkout/page.tsx"),
    "utf8"
  );
  assert.match(checkoutPage, /Copy UPI ID/);
  assert.match(checkoutPage, /Copy Amount/);
  assert.doesNotMatch(checkoutPage, /UPI_APPS/);
  assert.doesNotMatch(checkoutPage, /tez:\/\/upi\/pay|phonepe:\/\/pay|paytmmp:\/\/pay|bhim:\/\/upi\/pay/);

  // 5. Verify payment proof ownership, uniqueness, and admin preview error handling
  const storeService = fs.readFileSync(
    path.join(process.cwd(), "src/lib/data/store-service.ts"),
    "utf8"
  );
  assert.match(storeService, /submitCustomerRepairPaymentProof[\s\S]*requireOwnedProof/);
  assert.match(storeService, /dupAssetOnOrder \|\| dupAssetOnRepair/);
  assert.match(storeService, /dupProofOnRepair \|\| dupProofOnOrder/);

  const adminOrders = fs.readFileSync(
    path.join(process.cwd(), "src/app/admin/(protected)/orders/page.tsx"),
    "utf8"
  );
  assert.match(adminOrders, /key=\{previewUrl\}/);
  assert.match(adminOrders, /Payment screenshot is unavailable/);

  const adminRepairs = fs.readFileSync(
    path.join(process.cwd(), "src/app/admin/(protected)/repairs/page.tsx"),
    "utf8"
  );
  assert.match(adminRepairs, /key=\{previewUrl\}/);
  assert.match(adminRepairs, /Image is unavailable/);

  // 6. Verify SQL migration is strictly additive
  const migrationSql = fs.readFileSync(
    path.join(process.cwd(), "prisma/migrations/20261229_repair_payment_lifecycle.sql"),
    "utf8"
  );
  assert.doesNotMatch(migrationSql, /\b(DROP\s+TABLE|DROP\s+COLUMN|TRUNCATE)\b/i);
  assert.match(migrationSql, /ADD COLUMN IF NOT EXISTS/i);

  console.log("PASS: repair lifecycle, notification popup, auth, and migration checks passed.");
}

run();
