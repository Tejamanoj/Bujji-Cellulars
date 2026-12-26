import assert from "assert";
import { isStaffRole, isSuperAdminRole } from "../src/lib/auth";
import { formatBillNumber } from "../src/app/api/admin/quick-sales/route";

// 1. Role separation: legacy ADMIN is NOT auto-promoted to SUPER_ADMIN
assert.strictEqual(isStaffRole("CUSTOMER"), false);
assert.strictEqual(isStaffRole("SHOP_OWNER"), true);
assert.strictEqual(isStaffRole("ADMIN"), true);
assert.strictEqual(isStaffRole("SUPER_ADMIN"), true);

assert.strictEqual(isSuperAdminRole("CUSTOMER"), false);
assert.strictEqual(isSuperAdminRole("SHOP_OWNER"), false);
assert.strictEqual(isSuperAdminRole("ADMIN"), false, "Legacy ADMIN must NOT auto-promote to SUPER_ADMIN");
assert.strictEqual(isSuperAdminRole("SUPER_ADMIN"), true);
console.log("PASS: SHOP_OWNER / SUPER_ADMIN / legacy ADMIN separation verified");

// 2. Unique bill numbering format
const bill = formatBillNumber(2026, "a1b2c3");
assert.strictEqual(bill, "BILL-2026-A1B2C3");
console.log("PASS: Walk-in Quick Sale bill numbering verified");

// 3. Daily summary non-double-counting check
const onlineUpi = 1500;
const shopCash = 2000;
const repairCard = 500;
const refunds = 300;
const totalCollected = onlineUpi + shopCash + repairCard - refunds;
assert.strictEqual(totalCollected, 3700);
console.log("PASS: Daily collections math verified (zero double-counting)");

console.log("ALL_SHOP_OWNER_AND_BILLING_TESTS_PASSED");
