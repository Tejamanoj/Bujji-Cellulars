import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { buildOtpAuthUri, generateTotpSecret } from "@/lib/security/totp";
import { handleApiError } from "@/lib/api-helpers";

export async function POST() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "MFA enrollment requires live PostgreSQL connection." },
        { status: 503 }
      );
    }

    const secret = generateTotpSecret();
    const otpauthUri = buildOtpAuthUri(secret, admin.email, "Bujji Cellulars");
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
      margin: 2,
      width: 220,
    });

    await prisma.user.update({
      where: { id: admin.userId },
      data: { mfaSecret: secret, mfaEnabled: false },
    });

    return NextResponse.json(
      { secret, otpauthUri, qrDataUrl },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
