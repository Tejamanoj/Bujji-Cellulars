import { after } from "next/server";
import { sendNotification } from "web-push";
import { prisma } from "@/lib/db";

const titles = {
  PLACED: "Order received",
  VERIFY: "Payment verified",
  CASH_COLLECTED: "Cash payment received",
  REFUNDED: "Refund processed",
  SHIPPED: "Order dispatched",
  DELIVERED: "Order delivered",
  READY_FOR_PICKUP: "Order ready for pickup",
  BOOKING_RECEIVED: "Repair booked",
  REPAIR_READY: "Repair ready for pickup",
  COMPLETED: "Repair completed",
} as const;

type Event = keyof typeof titles;
async function deliver(kind: Event, id: string) {
  const repair = kind === "BOOKING_RECEIVED" || kind === "REPAIR_READY" || kind === "COMPLETED";
  // Resolve ownership from the committed record, never a supplied phone or email.
  const row = repair
    ? await prisma.repairBooking.findUnique({ where: { id }, select: { userId: true, referenceNumber: true } })
    : await prisma.order.findUnique({ where: { id }, select: { userId: true, orderNumber: true } });
  if (!row?.userId) return;
  const userId = row.userId;
  const reference = "orderNumber" in row ? row.orderNumber : row.referenceNumber;
  const inserted = await prisma.customerAlert.createMany({
    data: [{ userId, reference, title: titles[kind], eventKey: JSON.stringify([kind, id]) }],
    skipDuplicates: true,
  });
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!inserted.count || !publicKey || !privateKey) return;
  const devices = await prisma.customerDevice.findMany({
    where: { userId, user: { isActive: true, role: { name: "CUSTOMER" } } },
  });
  await Promise.allSettled(devices.map(async device => {
    const { endpoint, auth, p256dh } = device;
    try {
      await sendNotification({ endpoint, keys: { auth, p256dh } },
        JSON.stringify({ title: titles[kind] }), {
          TTL: 3600, timeout: 6000,
          vapidDetails: { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || "mailto:support@bujjicellulars.in" },
        });
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await prisma.customerDevice.deleteMany({ where: { id: device.id, userId, auth } });
      } else console.warn("CUSTOMER_PUSH_FAILED");
    }
  }));
}

export function notifyCustomer(kind: Event, id: string) {
  try {
    after(async () => {
      try { await deliver(kind, id); }
      catch { console.warn("CUSTOMER_ALERT_FAILED"); }
    });
  } catch { console.warn("CUSTOMER_ALERT_NOT_SCHEDULED"); }
}
