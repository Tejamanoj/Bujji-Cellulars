import { z } from "zod";
import { prisma } from "@/lib/db";
import { isDemoProduct } from "@/lib/data/demo-records";

const ids = z.array(z.string().min(1).max(128)).min(1).max(100);

export async function POST(req: Request) {
  const parsed = ids.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json([], { status: 400 });
  try {
    const where = { isActive: true, isDemo: false, id: { in: parsed.data } };
    const rows = await prisma.product.findMany({
      where,
      select: {
        id: true, slug: true, model: true, name: true,
        inventory: { select: { stockQuantity: true, reservedQuantity: true } },
        variants: { where: { isActive: true }, select: { id: true, name: true, stockQuantity: true } },
      },
    });
    return Response.json(rows.filter(p => !isDemoProduct(p)).map(p => ({
      id: p.id,
      available: p.inventory ? Math.max(0, p.inventory.stockQuantity - p.inventory.reservedQuantity) : 0,
      variants: p.variants.map(v => ({
        id: v.id,
        stockQuantity: p.variants.length === 1 && v.name === "Standard"
          ? Math.max(0, (p.inventory?.stockQuantity ?? 0) - (p.inventory?.reservedQuantity ?? 0))
          : v.stockQuantity,
      })),
    })), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json([], { status: 503 });
  }
}
