import { NextResponse } from "next/server";
import { setMfaChallengeCookie, setSessionCookie } from "@/lib/auth";
import { loginSchema } from "@/lib/validations/schemas";
import { authenticateUser } from "@/lib/data/store-service";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`login:${ip}`, 15, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const user = await authenticateUser(parsed.email, parsed.password);

    if (!user) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.role === "ADMIN" && (await isDatabaseAvailable())) {
      const dbUser = await prisma.user.findUnique({
        where: { id: user.userId },
        select: { mfaEnabled: true, mfaSecret: true, sessionVersion: true },
      });
      if (dbUser?.mfaEnabled && dbUser.mfaSecret) {
        await setMfaChallengeCookie({
          userId: user.userId,
          email: user.email,
          name: user.name,
          role: "ADMIN",
          sessionVersion: dbUser.sessionVersion,
        });
        return NextResponse.json(
          { mfaRequired: true, email: user.email },
          { headers: { "Cache-Control": "private, no-store, max-age=0" } }
        );
      }
    }

    await setSessionCookie(user);
    return NextResponse.json({ user });
  } catch (error) {
    return handleApiError(error);
  }
}
