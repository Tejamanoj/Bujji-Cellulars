import assert from "node:assert/strict";
import {
  adminPaymentActionSchema,
  normalizeUpiReference,
  paymentProofSchema,
  validateOfficialSocialUrl,
} from "../src/lib/validations/schemas";

// 1. Mandatory payment screenshot enforcement
assert.equal(paymentProofSchema.safeParse({ screenshotUrl: "" }).success, false);
assert.equal(
  paymentProofSchema.safeParse({ screenshotUrl: "https://evil.com/fake.png" }).success,
  false
);
assert.equal(
  paymentProofSchema.safeParse({ screenshotUrl: "/api/uploads/asset/valid_id_123" }).success,
  true
);
assert.equal(
  paymentProofSchema.safeParse({
    screenshotUrl: "/api/uploads/asset/valid_id_123",
    upiReference: "123",
  }).success,
  false,
  "Short UTR should be rejected when supplied"
);
assert.equal(
  paymentProofSchema.safeParse({
    screenshotUrl: "/api/uploads/asset/valid_id_123",
    upiReference: "412345678901",
  }).success,
  true,
  "Valid screenshot + UTR should pass"
);
console.log("PASS: Mandatory screenshot and UTR format validation verified");

// 2. UTR normalization
assert.equal(normalizeUpiReference("  ab 123-456 "), "AB123-456");
assert.equal(normalizeUpiReference("   "), null);
assert.equal(normalizeUpiReference(null), null);
console.log("PASS: UTR normalization verified");

// 3. Admin payment lifecycle action validation
for (const action of [
  "VERIFY",
  "UNDER_INVESTIGATION",
  "REJECT",
  "REFUND_REQUIRED",
  "REFUNDED",
  "CASH_COLLECTED",
] as const) {
  assert.equal(adminPaymentActionSchema.safeParse({ action }).success, true);
}
assert.equal(adminPaymentActionSchema.safeParse({ action: "AUTO_APPROVE" }).success, false);
console.log("PASS: Admin payment action schema verified");

// 4. Social media URL validation & XSS/domain blocking
assert.equal(
  validateOfficialSocialUrl("https://www.instagram.com/bujjicellulars", "instagram"),
  "https://www.instagram.com/bujjicellulars"
);
assert.equal(
  validateOfficialSocialUrl("https://facebook.com/bujjicellulars", "facebook"),
  "https://facebook.com/bujjicellulars"
);
assert.equal(
  validateOfficialSocialUrl("https://www.youtube.com/@bujjicellulars", "youtube"),
  "https://www.youtube.com/@bujjicellulars"
);
assert.equal(validateOfficialSocialUrl("", "instagram"), null);

for (const bad of [
  "http://instagram.com/bujjicellulars",
  "javascript:alert(1)",
  "https://evil.com/instagram.com/bujjicellulars",
  "https://instagram.com/",
]) {
  assert.throws(() => validateOfficialSocialUrl(bad, "instagram"));
}
console.log("PASS: Official social domain & HTTPS/XSS validation verified");
console.log("ALL_PAYMENT_SYSTEM_UNIT_TESTS_PASSED");
