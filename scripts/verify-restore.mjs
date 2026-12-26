import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { decryptBackupBuffer } from "./backup-crypto.mjs";
import {
  downloadDriveBackup,
  getGoogleAccessToken,
  listDriveBackups,
} from "./backup-gdrive.mjs";

async function main() {
  const restoreDbUrl = process.env.VERIFY_RESTORE_DATABASE_URL;
  const encKey = process.env.BACKUP_ENCRYPTION_KEY;
  const folderId = process.env.GDRIVE_FOLDER_ID || "";

  if (!restoreDbUrl) {
    throw new Error("VERIFY_RESTORE_DATABASE_URL is required (must be isolated temp Postgres).");
  }
  if (!restoreDbUrl.includes("localhost") && !restoreDbUrl.includes("127.0.0.1")) {
    throw new Error("Refusing to run restore verification against a non-local database URL.");
  }

  const accessToken = await getGoogleAccessToken();
  const files = await listDriveBackups(folderId, accessToken);
  if (files.length === 0) {
    throw new Error("No backups found in Google Drive folder to verify.");
  }

  const latest = files[0];
  console.log(`Downloading latest backup for isolated restore check: ${latest.name}`);
  const encrypted = await downloadDriveBackup(latest.id, accessToken);
  const plain = decryptBackupBuffer(encrypted, encKey);

  const tmpFile = path.join(os.tmpdir(), `bujji-verify-${Date.now()}.dump`);
  try {
    fs.writeFileSync(tmpFile, plain);
    execFileSync(
      "pg_restore",
      ["--no-owner", "--no-acl", "--clean", "--if-exists", "--dbname", restoreDbUrl, tmpFile],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    const out = execFileSync(
      "psql",
      [
        restoreDbUrl,
        "-t",
        "-A",
        "-c",
        `SELECT 'products=' || count(*) FROM "Product" UNION ALL SELECT 'orders=' || count(*) FROM "Order" UNION ALL SELECT 'repairs=' || count(*) FROM "RepairBooking" UNION ALL SELECT 'users=' || count(*) FROM "User";`,
      ],
      { encoding: "utf8" }
    );
    console.log("Isolated restore verification succeeded:\n" + out.trim());
  } finally {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // Ignore cleanup error
    }
  }
}

main().catch((err) => {
  console.error("Restore verification failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
