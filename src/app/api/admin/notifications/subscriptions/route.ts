import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { isValidPushEndpoint } from "@/lib/notifications/types";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({
    p256dh: z.string().min(10).max(300),
    auth: z.string().min(8).max(120),
  }),
  deviceLabel: z.string().trim().max(80).optional(),
  allowGenericWhenLoggedOut: z.boolean().optional().default(false),
});

export async function GET() {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const devices = await prisma.adminPushSubscription.findMany({
      where: { userId: admin.userId, isActive: true },
      select: {
        id: true,
        deviceLabel: true,
        allowGenericWhenLoggedOut: true,
        createdAt: true,
        lastUsedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(
      {
        devices,
        vapidPublicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const body = await req.json();
    const parsed = subscriptionSchema.parse(body);

    if (!isValidPushEndpoint(parsed.endpoint)) {
      return NextResponse.json(
        { error: "Unsupported or invalid push service endpoint." },
        { status: 400, headers: NO_STORE }
      );
    }

    const userAgent = req.headers.get("user-agent")?.slice(0, 240) || null;
    const saved = await prisma.adminPushSubscription.upsert({
      where: { endpoint: parsed.endpoint },
      update: {
        userId: admin.userId,
        p256dh: parsed.keys.p256dh,
        auth: parsed.keys.auth,
        deviceLabel: parsed.deviceLabel || "Admin Device",
        userAgent,
        allowGenericWhenLoggedOut: parsed.allowGenericWhenLoggedOut,
        isActive: true,
      },
      create: {
        userId: admin.userId,
        endpoint: parsed.endpoint,
        p256dh: parsed.keys.p256dh,
        auth: parsed.keys.auth,
        deviceLabel: parsed.deviceLabel || "Admin Device",
        userAgent,
        allowGenericWhenLoggedOut: parsed.allowGenericWhenLoggedOut,
        isActive: true,
      },
      select: { id: true, deviceLabel: true, allowGenericWhenLoggedOut: true },
    });

    return NextResponse.json({ device: saved }, { status: 201, headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Notification service unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json(
        { error: "Device ID is required." },
        { status: 400, headers: NO_STORE }
      );
    }

    await prisma.adminPushSubscription.updateMany({
      where: { id, userId: admin.userId },
      data: { isActive: false },
    });

    return NextResponse.json({ ok: true }, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
