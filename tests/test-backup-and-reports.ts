import assert from "assert";
import crypto from "crypto";
import {
  decryptBackupBuffer,
  encryptBackupBuffer,
  selectBackupsToDelete,
} from "../scripts/backup-crypto.mjs";
import {
  buildSafeCsv,
  buildSafeXlsx,
  sanitizeSpreadsheetCell,
} from "../src/lib/reports/export-security";
import { getIstDayBoundsUtc } from "../src/lib/reports/business-reports";
import { verifyBackupSignature } from "../src/app/api/admin/backups/callback/route";

async function run() {
  // 1. AES-256-GCM encrypt/decrypt round-trip + unique nonces + tamper detection
  const key = crypto.randomBytes(32).toString("hex");
  const sample = Buffer.from("Bujji Cellulars synthetic pg_dump archive payload");
  const enc1 = encryptBackupBuffer(sample, key);
  const enc2 = encryptBackupBuffer(sample, key);
  assert.notDeepStrictEqual(enc1.encrypted, enc2.encrypted, "Unique nonces required");
  assert.strictEqual(decryptBackupBuffer(enc1.encrypted, key).toString(), sample.toString());
  assert.strictEqual(enc1.alg, "AES-256-GCM");

  const tampered = Buffer.from(enc1.encrypted);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => decryptBackupBuffer(tampered, key), "Tampered backup must fail auth tag check");
  const wrongKey = crypto.randomBytes(32).toString("hex");
  assert.throws(() => decryptBackupBuffer(enc1.encrypted, wrongKey), "Wrong key must fail");
  console.log("PASS: AES-256-GCM encryption, unique nonce, and tamper detection verified");

  // 2. Retention logic NEVER deletes newest verified backup
  const files = Array.from({ length: 35 }).map((_, i) => ({
    id: `d-${i}`,
    tier: "DAILY",
    createdTime: new Date(Date.now() - i * 86_400_000).toISOString(),
  }));
  const toDelete = selectBackupsToDelete(files, 30, 12, "d-34");
  assert.strictEqual(toDelete.some((f) => f.id === "d-34"), false, "Must never delete newest verified backup");
  assert.strictEqual(toDelete.length, 4, "Should rotate older surplus daily files only");
  console.log("PASS: Rolling 30-daily / 12-monthly retention preserves last verified backup");

  // 3. Spreadsheet formula injection protection (CSV + XLSX)
  assert.strictEqual(sanitizeSpreadsheetCell("=SUM(A1:A5)"), "'=SUM(A1:A5)");
  assert.strictEqual(sanitizeSpreadsheetCell("+1+1"), "'+1+1");
  assert.strictEqual(sanitizeSpreadsheetCell("-CMD|' /C calc'!A0"), "'-CMD|' /C calc'!A0");
  assert.strictEqual(sanitizeSpreadsheetCell("@SUM(1+1)"), "'@SUM(1+1)");
  const csv = buildSafeCsv(["Name", "Note"], [{ name: "=EVIL()", note: "ok, fine" }], ["name", "note"]);
  assert.ok(csv.includes("'=EVIL()"));
  const xlsx = await buildSafeXlsx("Orders", ["Name", "Amount"], [{ name: "=CMD()", amount: 1500 }], ["name", "amount"]);
  assert.ok(xlsx.length > 1000, "XLSX buffer should be valid and non-empty");
  console.log("PASS: CSV/XLSX export and formula injection protection verified");

  // 4. IST date boundary math (2026-12-26 00:00 IST == 2026-12-25 18:30 UTC)
  const bounds = getIstDayBoundsUtc("2026-12-26");
  assert.strictEqual(bounds.start.toISOString(), "2026-12-25T18:30:00.000Z");
  assert.strictEqual(bounds.end.toISOString(), "2026-12-26T18:29:59.999Z");
  console.log("PASS: IST (UTC+05:30) day boundary math verified");

  // 5. HMAC backup callback verification fails closed
  const payload = JSON.stringify({ status: "SUCCESS" });
  const secret = "test-callback-secret";
  const goodSig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  assert.strictEqual(verifyBackupSignature(payload, goodSig, secret), true);
  assert.strictEqual(verifyBackupSignature(payload, goodSig, undefined), false);
  assert.strictEqual(verifyBackupSignature(payload, "deadbeef", secret), false);
  console.log("PASS: Backup callback HMAC verification fails closed");

  console.log("ALL_BACKUP_AND_REPORTS_TESTS_PASSED");
}

run().catch((err) => {
  console.error("TEST_FAILED:", err);
  process.exit(1);
});
