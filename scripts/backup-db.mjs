import crypto from "crypto";
import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { encryptBackupBuffer } from "./backup-crypto.mjs";
import {
  getGoogleAccessToken,
  rotateOldDriveBackups,
  uploadEncryptedBackupToDrive,
} from "./backup-gdrive.mjs";

function getIstDateStamp() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${map.hour}${map.minute}`,
    isFirstOfMonth: map.day === "01",
  };
}

async function sendCallback(payload) {
  const callbackUrl = process.env.BACKUP_CALLBACK_URL;
  const secret = process.env.BACKUP_CALLBACK_SECRET;
  if (!callbackUrl || !secret) return;
  const body = JSON.stringify(payload);
  const sig = crypto.createHmac("sha256", secret).update(body).digest("hex");
  await fetch(callbackUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Backup-Signature": sig,
    },
    body,
  }).catch(() => {
    console.warn("Backup callback webhook could not be reached.");
  });
}

async function main() {
  const dbUrl = process.env.BACKUP_DATABASE_URL;
  const encKey = process.env.BACKUP_ENCRYPTION_KEY;
  const folderId = process.env.GDRIVE_FOLDER_ID || "";
  const triggerType = process.env.BACKUP_TRIGGER_TYPE === "MANUAL" ? "MANUAL" : "SCHEDULED";
  const triggeredById = process.env.BACKUP_TRIGGERED_BY_ID || null;

  if (!dbUrl) throw new Error("BACKUP_DATABASE_URL (direct least-privilege URL) is required.");
  if (!encKey) throw new Error("BACKUP_ENCRYPTION_KEY is required.");

  const ist = getIstDateStamp();
  const tier = ist.isFirstOfMonth ? "MONTHLY" : "DAILY";
  const tierSlug = tier.toLowerCase();
  const fileName = `bujji-backup-${tierSlug}-${ist.date}-${ist.time}IST.dump.enc`;
  const tmpFile = path.join(os.tmpdir(), `bujji-${Date.now()}.dump`);
  const startedAt = new Date().toISOString();

  try {
    // Use pg_dump custom format with direct Neon connection (never logs URL)
    execFileSync(
      "pg_dump",
      ["--format=custom", "--no-owner", "--no-acl", "--file", tmpFile, dbUrl],
      { stdio: ["ignore", "pipe", "pipe"] }
    );

    const plainBuffer = fs.readFileSync(tmpFile);
    if (plainBuffer.length === 0) {
      throw new Error("pg_dump produced an empty archive.");
    }

    const { encrypted, encryptedSha256, alg } = encryptBackupBuffer(plainBuffer, encKey);
    const accessToken = await getGoogleAccessToken();
    const uploaded = await uploadEncryptedBackupToDrive(encrypted, fileName, folderId, accessToken);

    // Rotate ONLY after new upload succeeded and size matched
    const deletedCount = await rotateOldDriveBackups(folderId, accessToken, uploaded.id, 30, 12);

    await sendCallback({
      triggerType,
      status: "SUCCESS",
      retentionTier: tier,
      storageProvider: "GOOGLE_DRIVE",
      externalFileId: uploaded.id,
      fileName,
      sizeBytes: encrypted.length,
      checksumSha256: encryptedSha256,
      encryptionAlg: alg,
      startedAt,
      completedAt: new Date().toISOString(),
      triggeredById,
    });

    console.log(
      `Backup succeeded: ${fileName} (${encrypted.length} bytes, rotated ${deletedCount} old files).`
    );
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message.slice(0, 240) : "Unknown backup failure";
    await sendCallback({
      triggerType,
      status: "FAILED",
      retentionTier: tier,
      storageProvider: "GOOGLE_DRIVE",
      fileName,
      errorMessage: safeMsg,
      startedAt,
      completedAt: new Date().toISOString(),
      triggeredById,
    });
    console.error(`Backup failed: ${safeMsg}`);
    process.exitCode = 1;
  } finally {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // Ignore temp cleanup error
    }
  }
}

main();
