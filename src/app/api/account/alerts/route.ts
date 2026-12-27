import { cookies } from "next/headers";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { isValidPushEndpoint } from "@/lib/notifications/types";
import { checkRateLimit } from "@/lib/security/rate-limit";

const reply = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const deviceCookie = "bc_customer_device";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), ids: z.array(z.string().max(80)).max(30) }),
  z.object({ action: z.literal("off") }),
  z.object({
    action: z.literal("on"),
    endpoint: z.string().url().max(1500).refine(url => {
      if (!isValidPushEndpoint(url)) return false;
      const p = new URL(url);
      return !p.username && !p.password && !p.port;
    }),
    keys: z.object({
      auth: z.string().regex(/^[\w-]{22}={0,2}$/),
      p256dh: z.string().regex(/^[\w-]{87}=?$/),
    }),
  }),
]);

async function handle(req?: Request) {
  try {
    const session = await getSessionUser();
    if (!session || session.role !== "CUSTOMER") return reply({}, 401);
    const userId = session.userId;
    const owner = await prisma.user.findFirst({
      where: { id: userId, isActive: true, role: { name: "CUSTOMER" }, sessionVersion: session.sessionVersion ?? 1 },
      select: { id: true },
    });
    if (!owner) return reply({}, 401);
    const jar = await cookies();
    const id = jar.get(deviceCookie)?.value;
    if (req) {
      if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
        req.headers.get("sec-fetch-site") === "cross-site") return reply({}, 403);
      if (!checkRateLimit("customer-alerts:" + userId, 30, 60000).allowed) return reply({}, 429);
      const parsed = schema.safeParse(await req.json().catch(() => null));
      if (!parsed.success) return reply({}, 400);
      const input = parsed.data;
      if (input.action === "read") {
        await prisma.customerAlert.updateMany({
          where: { userId, id: { in: input.ids }, readAt: null }, data: { readAt: new Date() },
        });
      } else if (input.action === "off") {
        if (id) await prisma.customerDevice.deleteMany({ where: { id, userId } });
        jar.delete(deviceCookie);
      } else {
        if (!process.env.VAPID_PRIVATE_KEY || !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return reply({}, 503);
        const newId = crypto.randomUUID();
        await prisma.$transaction(async tx => {
          if (id) await tx.customerDevice.deleteMany({ where: { id, userId } });
          const data = { id: newId, userId, ...input.keys };
          await tx.customerDevice.upsert({
            where: { endpoint: input.endpoint }, create: { endpoint: input.endpoint, ...data }, update: data,
          });
        });
        jar.set(deviceCookie, newId, { httpOnly: true, sameSite: "lax", path: "/",
          secure: process.env.NODE_ENV === "production", maxAge: 31536000 });
      }
      return reply({ ok: true });
    }
    const [alerts, unread, device] = await Promise.all([
      prisma.customerAlert.findMany({
        where: { userId }, orderBy: [{ readAt: { sort: "desc", nulls: "first" } }, { createdAt: "desc" }],
        take: 30, select: { id: true, title: true, reference: true, readAt: true, createdAt: true },
      }),
      prisma.customerAlert.count({ where: { userId, readAt: null } }),
      id ? prisma.customerDevice.findFirst({ where: { id, userId }, select: { id: true } }) : null,
    ]);
    return reply({ alerts, unread, enabled: !!device,
      publicKey: process.env.VAPID_PRIVATE_KEY ? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY : null });
  } catch { return reply({}, 503); }
}
export function GET() { return handle(); }
export function POST(req: Request) { return handle(req); }
