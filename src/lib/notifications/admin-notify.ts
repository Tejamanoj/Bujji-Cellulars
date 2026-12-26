import { sendNotification, setVapidDetails } from "web-push";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import {
  isCategoryEnabled,
  normalizePreferences,
  type AdminNotificationCategory,
} from "@/lib/notifications/types";

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject =
    process.env.VAPID_SUBJECT || "mailto:support@bujjicellulars.in";
  if (!publicKey || !privateKey) {
    return false;
  }
  setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export interface CreateAdminNotificationInput {
  category: AdminNotificationCategory;
  title: string;
  message: string;
  /** Safe lock-screen title — NEVER include customer name, phone, address, or payment proof */
  genericTitle: string;
  /** Safe lock-screen body — NEVER include PII */
  genericBody: string;
  referenceId?: string;
  targetUrl?: string;
  /** Unique key preventing duplicate notifications on retries */
  dedupeKey: string;
}

async function sendWithRetry(
  subscription: { endpoint: string; p256dh: string; auth: string },
  payloadJson: string
): Promise<"SENT" | "GONE" | "FAILED"> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        payloadJson,
        { TTL: 60 * 60 * 12 }
      );
      return "SENT";
    } catch (err) {
      const statusCode =
        err && typeof err === "object" && "statusCode" in err
          ? Number((err as { statusCode?: unknown }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        return "GONE";
      }
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }
  }
  return "FAILED";
}

/**
 * Safely creates a deduplicated AdminNotification AFTER the business DB
 * transaction commits and dispatches generic VAPID Web Push alerts.
 * NEVER throws — notification failures must never interrupt orders/repairs.
 */
export async function emitAdminNotification(
  input: CreateAdminNotificationInput
): Promise<void> {
  try {
    if (!(await isDatabaseAvailable())) return;

    try {
      await prisma.adminNotification.create({
        data: {
          category: input.category,
          title: input.title.slice(0, 140),
          message: input.message.slice(0, 400),
          genericTitle: input.genericTitle.slice(0, 80),
          genericBody: input.genericBody.slice(0, 160),
          referenceId: input.referenceId ?? null,
          targetUrl: input.targetUrl || "/admin/dashboard",
          dedupeKey: input.dedupeKey,
        },
      });
    } catch (err) {
      // Ignore duplicate dedupeKey (P2002)
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "";
      if (code === "P2002") return;
      console.error("[notify] Failed to insert notification:", code || "ERROR");
      return;
    }

    if (!ensureVapidConfigured()) return;

    const now = new Date();
    const subs = await prisma.adminPushSubscription.findMany({
      where: {
        isActive: true,
        user: {
          isActive: true,
          role: { name: "ADMIN" },
        },
      },
      include: {
        user: {
          select: {
            id: true,
            notificationPreferences: true,
            adminSessions: {
              where: {
                revokedAt: null,
                expiresAt: { gt: now },
              },
              select: { id: true },
              take: 1,
            },
          },
        },
      },
    });

    const payloadJson = JSON.stringify({
      title: input.genericTitle,
      body: input.genericBody,
      url: input.targetUrl || "/admin/dashboard",
      tag: `bujji-${input.category.toLowerCase()}`,
    });

    await Promise.allSettled(
      subs.map(async (sub) => {
        const prefs = normalizePreferences(sub.user.notificationPreferences);
        if (!prefs.pushEnabled || !isCategoryEnabled(prefs, input.category)) {
          return;
        }
        const hasActiveSession = sub.user.adminSessions.length > 0;
        if (!hasActiveSession && !sub.allowGenericWhenLoggedOut) {
          return;
        }

        const result = await sendWithRetry(sub, payloadJson);
        if (result === "GONE") {
          await prisma.adminPushSubscription.update({
            where: { id: sub.id },
            data: { isActive: false },
          });
        } else if (result === "SENT") {
          await prisma.adminPushSubscription.update({
            where: { id: sub.id },
            data: { lastUsedAt: new Date() },
          });
        }
      })
    );
  } catch (err) {
    console.error(
      "[notify] Non-blocking notification error:",
      err instanceof Error ? err.name : "UNKNOWN"
    );
  }
}

export async function sendTestPushToUser(userId: string): Promise<{
  sent: number;
  deactivated: number;
  failed: number;
  vapidConfigured: boolean;
}> {
  if (!ensureVapidConfigured()) {
    return { sent: 0, deactivated: 0, failed: 0, vapidConfigured: false };
  }
  const subs = await prisma.adminPushSubscription.findMany({
    where: { userId, isActive: true },
  });
  const payload = JSON.stringify({
    title: "Bujji Cellulars Admin",
    body: "Test alert — push notifications are working on this device.",
    url: "/admin/notifications",
    tag: "bujji-test",
  });

  let sent = 0;
  let deactivated = 0;
  let failed = 0;
  for (const sub of subs) {
    const res = await sendWithRetry(sub, payload);
    if (res === "SENT") {
      sent += 1;
      await prisma.adminPushSubscription.update({
        where: { id: sub.id },
        data: { lastUsedAt: new Date() },
      });
    } else if (res === "GONE") {
      deactivated += 1;
      await prisma.adminPushSubscription.update({
        where: { id: sub.id },
        data: { isActive: false },
      });
    } else {
      failed += 1;
    }
  }
  return { sent, deactivated, failed, vapidConfigured: true };
}
