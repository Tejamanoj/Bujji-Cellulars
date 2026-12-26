import { isStaffRole } from "@/lib/auth";
import fs from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { PRIVATE_UPLOAD_FOLDERS } from "@/lib/security/uploads";

const ALLOWED_FOLDERS = new Set([
  "products",
  "payments",
  "repairs",
  "customizations",
]);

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

  const safeName = path.basename(filename);
  if (safeName !== filename || !/^[a-zA-Z0-9._-]+$/.test(safeName)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = MIME_MAP[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
  }

  const isPrivate = PRIVATE_UPLOAD_FOLDERS.has(folder);
  const uploadDir = path.join(process.cwd(), ".data", "uploads", folder);

  if (isPrivate) {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        {
          status: 401,
          headers: {
            "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
            Vary: "Cookie",
            "X-Content-Type-Options": "nosniff",
          },
        }
      );
    }

    let isAuthorizedAdmin = false;
    if (isStaffRole(user.role)) {
      try {
        await requireAdmin();
        isAuthorizedAdmin = true;
      } catch {
        isAuthorizedAdmin = false;
      }
    }

    if (!isAuthorizedAdmin) {
      // Fail closed: require matching ownerId metadata for non-admin access
      let ownerId: string | null = null;
      try {
        const metaRaw = await fs.readFile(
          path.join(uploadDir, `.${safeName}.meta.json`),
          "utf-8"
        );
        const meta = JSON.parse(metaRaw) as { ownerId?: string };
        ownerId = meta.ownerId || null;
      } catch {
        ownerId = null;
      }

      if (!ownerId || ownerId !== user.userId) {
        return NextResponse.json(
          { error: "Forbidden" },
          {
            status: 403,
            headers: {
              "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
              Vary: "Cookie",
              "X-Content-Type-Options": "nosniff",
            },
          }
        );
      }
    }
  }

  try {
    const buffer = await fs.readFile(path.join(uploadDir, safeName));
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        ...(isPrivate
          ? {
              "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
              Vary: "Cookie",
              "Content-Disposition": "inline",
            }
          : { "Cache-Control": "public, max-age=31536000, immutable" }),
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
