import { isStaffRole } from "@/lib/auth";
import { NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { buildSignedCloudinaryUrl } from "@/lib/security/uploads";

const PRIVATE_NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};

const FORMAT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function isAllowedUpstreamImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "res.cloudinary.com" ||
        parsed.hostname.endsWith(".cloudinary.com"))
    );
  } catch {
    return false;
  }
}

/**
 * Authorized asset delivery backed by Neon PostgreSQL ownership records.
 * - Private assets (repair photos, payment screenshots): proxied server-side
 *   AFTER verifying owning customer or active DB-validated ADMIN. Upstream
 *   signed Cloudinary URLs are NEVER returned to the client.
 * - Public assets (product catalog images): redirected to Cloudinary CDN.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!(await isDatabaseAvailable())) {
    return NextResponse.json(
      { error: "Asset service unavailable" },
      { status: 503, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  const asset = await prisma.uploadedAsset.findUnique({ where: { id } });
  if (!asset) {
    return NextResponse.json(
      { error: "Asset not found" },
      { status: 404, headers: PRIVATE_NO_STORE_HEADERS }
    );
  }

  if (asset.isPrivate) {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const isOwner = Boolean(asset.ownerId && asset.ownerId === user.userId);
    let isAuthorizedAdmin = false;
    if (!isOwner && isStaffRole(user.role)) {
      try {
        await requireAdmin();
        isAuthorizedAdmin = true;
      } catch {
        isAuthorizedAdmin = false;
      }
    }
    if (!isOwner && !isAuthorizedAdmin) {
      return NextResponse.json(
        { error: "Forbidden" },
        { status: 403, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    let upstreamUrl: string | null = null;

    if (
      asset.publicId &&
      asset.deliveryType === "authenticated" &&
      cloudName &&
      apiSecret
    ) {
      upstreamUrl = buildSignedCloudinaryUrl(
        cloudName,
        apiSecret,
        asset.publicId,
        asset.format,
        asset.version ?? undefined
      );
    } else if (isAllowedUpstreamImageUrl(asset.resourceUrl)) {
      upstreamUrl = asset.resourceUrl;
    }

    if (!upstreamUrl) {
      return NextResponse.json(
        { error: "Private asset storage is not available." },
        { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }

    try {
      const upstreamRes = await fetch(upstreamUrl, {
        cache: "no-store",
        redirect: "error",
      });
      if (!upstreamRes.ok) {
        return NextResponse.json(
          { error: "Unable to load private asset." },
          { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
        );
      }

      const rawType = upstreamRes.headers.get("content-type")?.split(";")[0]?.trim();
      const contentType =
        rawType && rawType.startsWith("image/")
          ? rawType
          : FORMAT_MIME[asset.format.toLowerCase()] || "application/octet-stream";

      const bytes = await upstreamRes.arrayBuffer();
      return new NextResponse(bytes, {
        status: 200,
        headers: {
          ...PRIVATE_NO_STORE_HEADERS,
          "Content-Type": contentType,
          "Content-Disposition": "inline",
          "Content-Length": String(bytes.byteLength),
        },
      });
    } catch {
      return NextResponse.json(
        { error: "Failed to retrieve private asset." },
        { status: 502, headers: PRIVATE_NO_STORE_HEADERS }
      );
    }
  }

  // Public product images stay on Cloudinary CDN for optimal performance.
  return NextResponse.redirect(asset.resourceUrl, {
    status: 302,
    headers: {
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
