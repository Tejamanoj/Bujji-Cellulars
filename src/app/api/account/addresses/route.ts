import { z } from "zod";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

const field = z.string().trim().min(1).max(100);
const address = z.object({
  label: z.enum(["Home", "Work", "Other"]),
  fullName: field,
  phone: z.string().max(25).transform(v => v.replace(/[ ()-]/g, "").replace(/^\+91/, ""))
    .pipe(z.string().regex(/^[6-9]\d{9}$/)),
  addressLine1: z.string().trim().min(3).max(200),
  addressLine2: z.string().trim().max(200).nullable(),
  city: field, state: field, postalCode: z.string().regex(/^[1-9]\d{5}$/),
});
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), id: field.optional(), address }),
  z.object({ action: z.literal("default"), id: field }),
  z.object({ action: z.literal("delete"), id: field }),
]);
function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function handle(req?: Request) {
  try {
    const session = await getSessionUser();
    if (!session || session.role !== "CUSTOMER") return reply({ error: "Please sign in as a customer." }, 401);
    if (req && (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
        req.headers.get("sec-fetch-site") === "cross-site")) return reply({}, 403);
    const change = req ? mutation.safeParse(await req.json().catch(() => null)) : null;
    if (change && !change.success) return reply({ error: "Check all fields, including mobile number and PIN." }, 400);
    const op = change?.data;
    const userId = session.userId;
    return await prisma.$transaction(async tx => {
      // Serialize writes even when the customer has no saved addresses yet.
      if (op) await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
      const owner = await tx.user.findFirst({
        where: { id: userId, isActive: true, role: { name: "CUSTOMER" }, sessionVersion: session.sessionVersion ?? 1 },
        select: { id: true },
      });
      if (!owner) return reply({ error: "Please sign in again." }, 401);
      const list = () => tx.address.findMany({
        where: { userId }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { id: true, label: true, fullName: true, phone: true, addressLine1: true,
          addressLine2: true, city: true, state: true, postalCode: true, isDefault: true },
      });
      let savedId: string | undefined;
      if (op) {
        const rows = await list();
        if (op.id && !rows.some(row => row.id === op.id)) return reply({ error: "Address unavailable. Refresh the page." }, 404);
        const next = op.action === "default" ? op.id :
          rows.find(row => op.action !== "delete" || row.id !== op.id)?.id;
        if (op.action === "delete") await tx.address.delete({ where: { userId, id: op.id } });
        if (op.action === "save") {
          if (op.id) await tx.address.update({ where: { userId, id: op.id }, data: op.address });
          else savedId = (await tx.address.create({ data: { ...op.address, userId, isDefault: !rows.length } })).id;
        }
        if (next) {
          await tx.address.updateMany({ where: { userId, isDefault: true, id: { not: next } }, data: { isDefault: false } });
          await tx.address.updateMany({ where: { userId, id: next, isDefault: false }, data: { isDefault: true } });
        }
      }
      return reply({ addresses: await list(), savedId });
    });
  } catch {
    return reply({ error: "Addresses unavailable. Please try again." }, 503);
  }
}
export function GET() { return handle(); }
export function POST(req: Request) { return handle(req); }
