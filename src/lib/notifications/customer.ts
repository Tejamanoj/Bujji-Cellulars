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
  REPAIR_ACCEPTED: "Repair request accepted",
  REPAIR_REJECTED: "Repair request declined",
  DEVICE_RECEIVED: "Device received at store",
  ESTIMATE_UPDATED: "Repair estimate updated",
  REPAIR_COMPLETED: "Repair work completed",
  PAYMENT_REQUESTED: "Repair payment requested",
  REPAIR_PAYMENT_VERIFIED: "Repair payment verified",
  REPAIR_PAYMENT_REJECTED: "Repair payment proof rejected",
  REPAIR_READY: "Repair ready for pickup",
  DEVICE_COLLECTED: "Device collected",
  COMPLETED: "Repair completed",
} as const;

const repairEvents = new Set<keyof typeof titles>([
  "BOOKING_RECEIVED",
  "REPAIR_ACCEPTED",
  "REPAIR_REJECTED",
  "DEVICE_RECEIVED",
  "ESTIMATE_UPDATED",
  "REPAIR_COMPLETED",
  "PAYMENT_REQUESTED",
  "REPAIR_PAYMENT_VERIFIED",
  "REPAIR_PAYMENT_REJECTED",
  "REPAIR_READY",
  "DEVICE_COLLECTED",
  "COMPLETED",
]);

type Event = keyof typeof titles;
async function deliver(kind: Event, id: string, suffix?: string) {
  const repair = repairEvents.has(kind);
  // Resolve ownership from the committed record, never a supplied phone or email.
  const row = repair
    ? await prisma.repairBooking.findUnique({ where: { id }, select: { userId: true, referenceNumber: true } })
    : await prisma.order.findUnique({ where: { id }, select: { userId: true, orderNumber: true } });
  if (!row?.userId) return;
  const userId = row.userId;
  const reference = "orderNumber" in row ? row.orderNumber : row.referenceNumber;
  const eventKey = suffix ? JSON.stringify([kind, id, suffix]) : JSON.stringify([kind, id]);
  const inserted = await prisma.customerAlert.createMany({
    data: [{ userId, reference, title: titles[kind], eventKey }],
    skipDuplicates: true,
  });
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!inserted.count || !publicKey || !privateKey) return;
  const devices = await prisma.customerDevice.findMany({
    where: { userId, user: { isActive: true, role: { name: "CUSTOMER" } } },
  });
  const url = repair ? "/repairs#my-repairs" : "/account?alerts=1";
  await Promise.allSettled(devices.map(async device => {
    const { endpoint, auth, p256dh } = device;
    try {
      await sendNotification({ endpoint, keys: { auth, p256dh } },
        JSON.stringify({ title: titles[kind], url }), {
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

export function notifyCustomer(kind: Event, id: string, suffix?: string) {
  try {
    after(async () => {
      try { await deliver(kind, id, suffix); }
      catch { console.warn("CUSTOMER_ALERT_FAILED"); }
    });
  } catch { console.warn("CUSTOMER_ALERT_NOT_SCHEDULED"); }
}
