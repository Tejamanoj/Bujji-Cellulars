import { NextResponse } from "next/server";
import { getSessionUser, requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { buildSignedCloudinaryUrl } from "@/lib/security/uploads";

/**
 * Authorized private asset delivery backed by Neon PostgreSQL ownership records.
 * Issues a signed Cloudinary authenticated URL (or redirects) only after verifying
 * that the caller is the owning customer or an active ADMIN.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!(await isDatabaseAvailable())) {
    return NextResponse.json(
      { error: "Asset service unavailable" },
      { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  }

  const asset = await prisma.uploadedAsset.findUnique({ where: { id } });
  if (!asset) {
    return NextResponse.json(
      { error: "Asset not found" },
      { status: 404, headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  }

  if (asset.isPrivate) {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const isOwner = Boolean(asset.ownerId && asset.ownerId === user.userId);
    let isAuthorizedAdmin = false;
    if (!isOwner && user.role === "ADMIN") {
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
        { status: 403, headers: { "Cache-Control": "private, no-store, max-age=0" } }
      );
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
    const apiSecret = process.env.CLOUDINARY_API_SECRET;
    if (
      asset.publicId &&
      asset.deliveryType === "authenticated" &&
      cloudName &&
      apiSecret
    ) {
      const signedUrl = buildSignedCloudinaryUrl(
        cloudName,
        apiSecret,
        asset.publicId,
        asset.format,
        asset.version ?? undefined
      );
      return NextResponse.redirect(signedUrl, {
        status: 302,
        headers: { "Cache-Control": "private, no-store, max-age=0" },
      });
    }
  }

  return NextResponse.redirect(asset.resourceUrl, {
    status: 302,
    headers: {
      "Cache-Control": asset.isPrivate
        ? "private, no-store, max-age=0"
        : "public, max-age=31536000, immutable",
    },
  });
}
