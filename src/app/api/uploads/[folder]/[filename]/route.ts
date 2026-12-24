import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

const ALLOWED_FOLDERS = new Set([
  "products",
  "payments",
  "repairs",
  "customizations",
]);

const PRIVATE_FOLDERS = new Set(["payments", "repairs", "customizations"]);

const MIME_MAP: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _req: Request,
  context: { params: Promise<{ folder: string; filename: string }> }
) {
  const { folder, filename } = await context.params;
  if (!ALLOWED_FOLDERS.has(folder)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Enforce authorization for sensitive customer/payment/repair uploads
  const isPrivate = PRIVATE_FOLDERS.has(folder);
  if (isPrivate) {
    const user = await getSessionUser();
    if (!user || (folder === "payments" && user.role !== "ADMIN")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }

  const fullPath = path.join(process.cwd(), ".data", "uploads", folder, safeName);
  try {
    const buffer = await fs.readFile(fullPath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": isPrivate
          ? "private, no-store, max-age=0"
          : "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
