import { cookies } from "next/headers";
import { isStaffRole } from "@/lib/auth";
import { NextResponse } from "next/server";
import { clearSessionCookie, getSessionUser } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as { endpoint?: string };
    const user = await getSessionUser();
    if (user?.role === "CUSTOMER") {
      const jar = await cookies();
      const id = jar.get("bc_customer_device")?.value;
      if (id) await prisma.customerDevice.deleteMany({ where: { id, userId: user.userId } });
      jar.delete("bc_customer_device");
    }
    if (user && isStaffRole(user.role) && (await isDatabaseAvailable())) {
      if (user.jti) {
        await prisma.adminSession.updateMany({
          where: { jti: user.jti, userId: user.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      // Remove push subscription on explicit logout unless the admin opted in to
      // keeping generic alerts on that explicitly trusted device.
      if (typeof body.endpoint === "string" && body.endpoint.trim()) {
        await prisma.adminPushSubscription.updateMany({
          where: {
            userId: user.userId,
            endpoint: body.endpoint.trim(),
            allowGenericWhenLoggedOut: false,
            isActive: true,
          },
          data: { isActive: false },
        });
      }
    }
  } catch {
    // Always clear cookie even if DB revoke fails
  }
  await clearSessionCookie();
  return NextResponse.json(
    { ok: true },
    { headers: { "Cache-Control": "private, no-store, max-age=0" } }
  );
}
