import assert from "node:assert/strict";
import {
  ALLOWED_SESSION_TIMEOUT_MINUTES,
  DEFAULT_SESSION_TIMEOUT_MINUTES,
  ABSOLUTE_ADMIN_SESSION_HOURS,
  isCategoryEnabled,
  isValidPushEndpoint,
  normalizePreferences,
  formatIstDateTime,
} from "../src/lib/notifications/types";

// 1. Default timeout & absolute lifetime constants
assert.equal(DEFAULT_SESSION_TIMEOUT_MINUTES, 30);
assert.equal(ABSOLUTE_ADMIN_SESSION_HOURS, 8);
assert.deepEqual([...ALLOWED_SESSION_TIMEOUT_MINUTES], [5, 15, 30, 60, 120, 240]);
console.log("PASS: Admin session timeout defaults (30m idle / 8h max) verified");

// 2. Push service endpoint SSRF / allowlist protection
assert.equal(
  isValidPushEndpoint("https://fcm.googleapis.com/fcm/send/abc123"),
  true
);
assert.equal(
  isValidPushEndpoint("https://web.push.apple.com/QAbc123"),
  true
);
assert.equal(
  isValidPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/xyz"),
  true
);
assert.equal(
  isValidPushEndpoint("http://fcm.googleapis.com/fcm/send/abc123"),
  false
);
assert.equal(
  isValidPushEndpoint("https://127.0.0.1/internal"),
  false
);
assert.equal(
  isValidPushEndpoint("https://evil.example.com/push"),
  false
);
console.log("PASS: Web Push endpoint allowlist & SSRF blocking verified");

// 3. Per-admin preference normalization & category filtering
const prefs = normalizePreferences({ enabled: true, codOrders: false });
assert.equal(isCategoryEnabled(prefs, "ORDER"), true);
assert.equal(isCategoryEnabled(prefs, "COD_ORDER"), false);
const muted = normalizePreferences({ enabled: false, newOrders: true });
assert.equal(isCategoryEnabled(muted, "ORDER"), false);
console.log("PASS: Per-admin notification preferences & category filtering verified");

// 4. IST formatting
const formatted = formatIstDateTime("2026-12-26T00:00:00.000Z");
assert.equal(formatted.includes("IST"), true);
console.log("PASS: IST timestamp formatting verified:", formatted);

console.log("ALL_NOTIFICATION_AND_SESSION_TESTS_PASSED");
