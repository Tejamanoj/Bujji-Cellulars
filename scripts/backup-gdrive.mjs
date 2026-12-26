import { selectBackupsToDelete } from "./backup-crypto.mjs";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE_FILES_URL = "https://www.googleapis.com/drive/v3/files";
const DRIVE_UPLOAD_URL = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size,createdTime";

export async function getGoogleAccessToken() {
  const clientId = process.env.GDRIVE_CLIENT_ID;
  const clientSecret = process.env.GDRIVE_CLIENT_SECRET;
  const refreshToken = process.env.GDRIVE_REFRESH_TOKEN;
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Missing Google Drive OAuth environment variables.");
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!res.ok) {
    throw new Error(`Google OAuth token refresh failed (HTTP ${res.status}).`);
  }
  const data = await res.json();
  if (!data.access_token) {
    throw new Error("Google OAuth response did not include an access token.");
  }
  return data.access_token;
}

export async function uploadEncryptedBackupToDrive(buffer, fileName, folderId, accessToken) {
  const boundary = `bujji_backup_${Date.now()}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: folderId ? [folderId] : undefined,
    mimeType: "application/octet-stream",
  });

  const preamble = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: application/octet-stream\r\n\r\n`
  );
  const ending = Buffer.from(`\r\n--${boundary}--`);
  const multipart = Buffer.concat([preamble, buffer, ending]);

  const res = await fetch(DRIVE_UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: multipart,
  });
  if (!res.ok) {
    throw new Error(`Google Drive upload failed (HTTP ${res.status}).`);
  }
  const created = await res.json();
  const uploadedSize = Number(created.size || 0);
  if (!created.id || uploadedSize !== buffer.length) {
    throw new Error(
      `Drive upload verification mismatch (expected ${buffer.length}B, got ${uploadedSize}B).`
    );
  }
  return created;
}

export async function listDriveBackups(folderId, accessToken) {
  const q = folderId
    ? `'${folderId}' in parents and trashed = false`
    : `name contains 'bujji-backup-' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: "files(id,name,size,createdTime)",
    pageSize: "200",
    orderBy: "createdTime desc",
  });
  const res = await fetch(`${DRIVE_FILES_URL}?${params.toString()}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Drive list failed (HTTP ${res.status}).`);
  }
  const data = await res.json();
  return (data.files || []).filter(f => /^bujji-backup-(daily|monthly)-[0-9:-]+IST[.]dump[.]enc$/.test(f.name)).map((f) => ({
    id: f.id,
    name: f.name,
    size: Number(f.size || 0),
    createdTime: f.createdTime,
    tier: f.name.includes("-monthly-") ? "MONTHLY" : "DAILY",
  }));
}

export async function downloadDriveBackup(fileId, accessToken) {
  const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`Google Drive download failed (HTTP ${res.status}).`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export async function rotateOldDriveBackups(
  folderId,
  accessToken,
  newestVerifiedId,
  dailyKeep = 30,
  monthlyKeep = 12
) {
  if (!newestVerifiedId) return 0;
  const files = await listDriveBackups(folderId, accessToken);
  const toDelete = selectBackupsToDelete(files, dailyKeep, monthlyKeep, newestVerifiedId);
  let deleted = 0;
  for (const file of toDelete) {
    const res = await fetch(`${DRIVE_FILES_URL}/${encodeURIComponent(file.id)}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (res.ok) deleted += 1;
  }
  return deleted;
}
