import crypto from "crypto";

const MAGIC_HEADER = Buffer.from("BUJJI_ENC_V1"); // 12 bytes
const IV_LENGTH = 12; // 96-bit unique nonce for AES-256-GCM
const AUTH_TAG_LENGTH = 16;

export function parseEncryptionKey(rawKey) {
  if (!rawKey || typeof rawKey !== "string") {
    throw new Error("BACKUP_ENCRYPTION_KEY is required.");
  }
  const trimmed = rawKey.trim();
  const key = /^[0-9a-fA-F]{64}$/.test(trimmed)
    ? Buffer.from(trimmed, "hex")
    : Buffer.from(trimmed, "base64");
  if (key.length !== 32) {
    throw new Error(
      "BACKUP_ENCRYPTION_KEY must decode to exactly 32 bytes (64 hex chars or base64)."
    );
  }
  return key;
}

export function sha256Hex(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

/**
 * Encrypts binary backup data with AES-256-GCM and a fresh random 96-bit nonce.
 * Envelope format: [12B magic "BUJJI_ENC_V1"][12B IV][16B authTag][ciphertext]
 */
export function encryptBackupBuffer(plainBuffer, rawKey) {
  const key = parseEncryptionKey(rawKey);
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(MAGIC_HEADER);
  const ciphertext = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  const encrypted = Buffer.concat([MAGIC_HEADER, iv, authTag, ciphertext]);
  return {
    encrypted,
    plainSha256: sha256Hex(plainBuffer),
    encryptedSha256: sha256Hex(encrypted),
    alg: "AES-256-GCM",
  };
}

/**
 * Decrypts and authenticates an encrypted backup envelope created by encryptBackupBuffer.
 * Throws immediately if the key is wrong or a single byte has been tampered with.
 */
export function decryptBackupBuffer(encryptedBuffer, rawKey) {
  const minLen = MAGIC_HEADER.length + IV_LENGTH + AUTH_TAG_LENGTH;
  if (!Buffer.isBuffer(encryptedBuffer) || encryptedBuffer.length < minLen) {
    throw new Error("Invalid encrypted backup envelope (too short).");
  }
  const header = encryptedBuffer.subarray(0, MAGIC_HEADER.length);
  if (!header.equals(MAGIC_HEADER)) {
    throw new Error("Invalid encrypted backup envelope (bad header).");
  }
  const key = parseEncryptionKey(rawKey);
  const ivStart = MAGIC_HEADER.length;
  const tagStart = ivStart + IV_LENGTH;
  const dataStart = tagStart + AUTH_TAG_LENGTH;

  const iv = encryptedBuffer.subarray(ivStart, tagStart);
  const authTag = encryptedBuffer.subarray(tagStart, dataStart);
  const ciphertext = encryptedBuffer.subarray(dataStart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(MAGIC_HEADER);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

/**
 * Pure retention selector for rolling 30 daily + 12 monthly backups.
 * NEVER marks the latest verified backup for deletion.
 * @param {Array<{ id: string, tier: string, createdTime: string }>} files
 * @param {number} [dailyKeepCount]
 * @param {number} [monthlyKeepCount]
 * @param {string | null} [newestVerifiedId]
 */
export function selectBackupsToDelete(
  files,
  dailyKeepCount = 30,
  monthlyKeepCount = 12,
  newestVerifiedId = null
) {
  const daily = files
    .filter((f) => f.tier === "DAILY")
    .sort((a, b) => b.createdTime.localeCompare(a.createdTime));
  const monthly = files
    .filter((f) => f.tier === "MONTHLY")
    .sort((a, b) => b.createdTime.localeCompare(a.createdTime));

  const toDelete = [];
  daily.slice(dailyKeepCount).forEach((f) => {
    if (f.id !== newestVerifiedId) toDelete.push(f);
  });
  monthly.slice(monthlyKeepCount).forEach((f) => {
    if (f.id !== newestVerifiedId) toDelete.push(f);
  });
  return toDelete;
}
