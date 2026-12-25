import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

const forgotSchema = z.object({
  email: z.string().email("Please enter a valid email address."),
});

const GENERIC_RESPONSE = {
  ok: true,
  message:
    "If an account exists for that email, a password reset link has been sent.",
};

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`forgot-password:${ip}`, 5, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many reset requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const { email } = forgotSchema.parse(body);
    const normalizedEmail = email.trim().toLowerCase();

    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Password reset service is temporarily unavailable." },
        { status: 503 }
      );
    }

    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail =
      process.env.EMAIL_FROM || "Bujji Cellulars <no-reply@bujjicellulars.in>";

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, email: true, isActive: true },
    });

    // Always return generic success message to prevent account enumeration
    if (!user || !user.isActive) {
      return NextResponse.json(GENERIC_RESPONSE, {
        headers: { "Cache-Control": "private, no-store, max-age=0" },
      });
    }

    // Never simulate email delivery when no email provider is configured
    if (!resendKey) {
      return NextResponse.json(
        {
          error:
            "Automated email delivery is not configured yet. Please contact the store owner to reset your password.",
          emailConfigured: false,
        },
        {
          status: 503,
          headers: { "Cache-Control": "private, no-store, max-age=0" },
        }
      );
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");
    const expiresAt = new Date(Date.now() + 30 * 60_000);

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    const origin =
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.URL ||
      new URL(req.url).origin ||
      "https://bujji-cellulars.vercel.app";
    const resetUrl = `${origin}/reset-password?token=${rawToken}`;

    const mailRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user.email],
        subject: "Reset your Bujji Cellulars password",
        text: `Use the link below to reset your password. This link expires in 30 minutes.\n\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      }),
    });

    if (!mailRes.ok) {
      return NextResponse.json(
        { error: "Unable to send reset email right now. Please try again later." },
        { status: 502 }
      );
    }

    return NextResponse.json(GENERIC_RESPONSE, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
