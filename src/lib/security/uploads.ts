import crypto from "crypto";
import fs from "fs/promises";
import path from "path";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_FOLDERS = new Set([
  "products",
  "payments",
  "repairs",
  "customizations",
]);

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

export async function validateAndStoreImage(
  file: File,
  folder: string
): Promise<{ url: string; size: number; ext: string }> {
  if (!ALLOWED_FOLDERS.has(folder)) {
    throw new Error("Invalid upload target folder.");
  }

  if (!file || file.size === 0) {
    throw new Error("Uploaded file is empty.");
  }

  if (file.size > MAX_FILE_BYTES) {
    throw new Error("Image exceeds maximum allowed size of 5 MB.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const ext = detectImageExtension(buffer);

  if (!ext) {
    throw new Error("Unsupported image format. Please upload JPG, PNG, or WEBP.");
  }

  // Optional Cloudinary integration when credentials are configured
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (cloudName && apiKey && apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folderPath = `bujji-cellulars/${folder}`;
    const signaturePayload = `folder=${folderPath}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto
      .createHash("sha1")
      .update(signaturePayload)
      .digest("hex");

    const form = new FormData();
    form.append("file", new Blob([buffer], { type: `image/${ext === "jpg" ? "jpeg" : ext}` }));
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", folderPath);
    form.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: "POST", body: form }
    );
    if (res.ok) {
      const data = (await res.json()) as { secure_url?: string };
      if (data.secure_url) {
        return { url: data.secure_url, size: file.size, ext };
      }
    }
  }

  // Validated local storage in .data/uploads/<folder>/ served via /api/uploads/<folder>/<filename>
  const uploadDir = path.join(process.cwd(), ".data", "uploads", folder);
  await fs.mkdir(uploadDir, { recursive: true });
  const fileName = `${crypto.randomUUID()}.${ext}`;
  const fullPath = path.join(uploadDir, fileName);
  await fs.writeFile(fullPath, buffer);

  return {
    url: `/api/uploads/${folder}/${fileName}`,
    size: file.size,
    ext,
  };
}
