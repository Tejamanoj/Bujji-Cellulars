import crypto from "crypto";
import dns from "dns/promises";
import fs from "fs/promises";
import net from "net";
import path from "path";

const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_FOLDERS = new Set([
  "products",
  "payments",
  "repairs",
  "customizations",
]);
export const PRIVATE_UPLOAD_FOLDERS = new Set([
  "payments",
  "repairs",
  "customizations",
]);

function detectImageExtension(buffer: Buffer): string | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpg";
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

/**
 * Builds a signed Cloudinary authenticated-delivery URL using SHA-1 signature.
 */
export function buildSignedCloudinaryUrl(
  cloudName: string,
  apiSecret: string,
  publicId: string,
  format: string,
  version?: number
): string {
  const pathSegment = `${publicId}.${format}`;
  const toSign = `${pathSegment}${apiSecret}`;
  const sig = crypto
    .createHash("sha1")
    .update(toSign)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .slice(0, 8);
  const versionSegment = version ? `v${version}/` : "";
  return `https://res.cloudinary.com/${cloudName}/image/authenticated/s--${sig}--/${versionSegment}${pathSegment}`;
}

export async function validateAndStoreImage(
  file: File,
  folder: string,
  ownerId?: string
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

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const isPrivate = PRIVATE_UPLOAD_FOLDERS.has(folder);

  if (cloudName && apiKey && apiSecret) {
    const timestamp = Math.floor(Date.now() / 1000);
    const folderPath = `bujji-cellulars/${folder}`;
    const type = isPrivate ? "authenticated" : "upload";
    const paramsToSign = isPrivate
      ? `folder=${folderPath}&timestamp=${timestamp}&type=${type}${apiSecret}`
      : `folder=${folderPath}&timestamp=${timestamp}${apiSecret}`;
    const signature = crypto
      .createHash("sha1")
      .update(paramsToSign)
      .digest("hex");

    const form = new FormData();
    form.append(
      "file",
      new Blob([buffer], { type: `image/${ext === "jpg" ? "jpeg" : ext}` })
    );
    form.append("api_key", apiKey);
    form.append("timestamp", String(timestamp));
    form.append("folder", folderPath);
    if (isPrivate) form.append("type", type);
    form.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: "POST", body: form }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        secure_url?: string;
        public_id?: string;
        version?: number;
        format?: string;
      };
      if (data.secure_url) {
        if (isPrivate) {
          const { isDatabaseAvailable, prisma } = await import("@/lib/db");
          if (await isDatabaseAvailable()) {
            const asset = await prisma.uploadedAsset.create({
              data: {
                ownerId: ownerId ?? null,
                folder,
                publicId: data.public_id ?? null,
                deliveryType: type,
                format: data.format ?? ext,
                version: typeof data.version === "number" ? data.version : null,
                resourceUrl: data.secure_url,
                sizeBytes: file.size,
                isPrivate: true,
              },
              select: { id: true },
            });
            return {
              url: `/api/uploads/asset/${asset.id}`,
              size: file.size,
              ext,
            };
          }
          if (process.env.NODE_ENV === "production") {
            throw new Error(
              "Database is required to persist private asset ownership."
            );
          }
        }
        return { url: data.secure_url, size: file.size, ext };
      }
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("Cloud image upload failed. Please try again.");
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Cloudinary storage is required in production. Local filesystem uploads are disabled."
    );
  }

  // Development-only local storage with ownership metadata sidecar
  const uploadDir = path.join(process.cwd(), ".data", "uploads", folder);
  await fs.mkdir(uploadDir, { recursive: true });
  const fileName = `${crypto.randomUUID()}.${ext}`;
  await fs.writeFile(path.join(uploadDir, fileName), buffer);
  if (isPrivate && ownerId) {
    await fs.writeFile(
      path.join(uploadDir, `.${fileName}.meta.json`),
      JSON.stringify({ ownerId, folder }),
      "utf-8"
    );
  }

  return {
    url: `/api/uploads/${folder}/${fileName}`,
    size: file.size,
    ext,
  };
}

function isBlockedIpAddress(ip: string): boolean {
  const clean = ip.replace(/^::ffff:/i, "");
  if (net.isIPv4(clean)) {
    const parts = clean.split(".").map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    return false;
  }
  if (net.isIPv6(clean)) {
    const low = clean.toLowerCase();
    return low === "::1" || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("fe80:");
  }
  return true;
}

export async function assertSafeRemoteImageUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid image URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Only HTTPS image URLs are allowed.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local")) {
    throw new Error("Blocked remote image host.");
  }
  if (net.isIP(host) && isBlockedIpAddress(host)) {
    throw new Error("Blocked internal IP address.");
  }
  const resolved = await dns.lookup(host, { all: true }).catch(() => []);
  if (resolved.length === 0 || resolved.some((r) => isBlockedIpAddress(r.address))) {
    throw new Error("Unable to verify safe public host for image URL.");
  }
  return parsed;
}

/**
 * Downloads a verified remote product image server-side (SSRF-protected)
 * and persists it into public Cloudinary product storage.
 */
export async function storeRemoteProductImage(
  rawUrl: string
): Promise<{ url: string; size: number; ext: string }> {
  const safeUrl = await assertSafeRemoteImageUrl(rawUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9_000);
  let res: Response;
  try {
    res = await fetch(safeUrl.toString(), {
      signal: controller.signal,
      redirect: "follow",
      headers: { "User-Agent": "BujjiCellularsCatalogBot/1.0" },
    });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    throw new Error(`Could not fetch remote image (HTTP ${res.status}).`);
  }
  const contentLength = Number(res.headers.get("content-length") || "0");
  if (contentLength > MAX_FILE_BYTES) {
    throw new Error("Remote image exceeds maximum 5 MB size.");
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_FILE_BYTES) {
    throw new Error("Remote image is empty or exceeds 5 MB.");
  }
  const ext = detectImageExtension(buffer);
  if (!ext) {
    throw new Error("Remote file is not a valid JPG, PNG, or WEBP image.");
  }
  const fakeFile = new File([buffer], `product.${ext}`, {
    type: `image/${ext === "jpg" ? "jpeg" : ext}`,
  });
  return validateAndStoreImage(fakeFile, "products");
}
