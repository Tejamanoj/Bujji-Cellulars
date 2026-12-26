import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { invalidateCatalogCache } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

const actionSchema = z.object({
  action: z.enum(["HIDE", "SHOW", "DELETE_UNREFERENCED"]),
});

export async function GET() {
  try {
    await requireSuperAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const demoCount = await prisma.product.count({
      where: { slug: { startsWith: "demo-" } },
    });
    const activeDemoCount = await prisma.product.count({
      where: { slug: { startsWith: "demo-" }, isActive: true },
    });

    return NextResponse.json(
      { demoCount, activeDemoCount },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireSuperAdmin();
    const { action } = actionSchema.parse(await req.json());

    if (action === "HIDE" || action === "SHOW") {
      const updated = await prisma.product.updateMany({
        where: { slug: { startsWith: "demo-" } },
        data: { isActive: action === "SHOW" },
      });
      await prisma.auditLog.create({
        data: {
          actorId: actor.userId,
          action: action === "HIDE" ? "DEMO_PRODUCTS_HIDDEN" : "DEMO_PRODUCTS_SHOWN",
          entityType: "Product",
          entityId: "bulk-demo",
          details: { count: updated.count },
        },
      });
      invalidateCatalogCache();
      revalidateTag("products", "max");
      revalidatePath("/");
      revalidatePath("/shop");
      return NextResponse.json({ ok: true, count: updated.count }, { headers: NO_STORE });
    }

    // DELETE_UNREFERENCED: never delete any product referenced by real orders or sales
    const candidates = await prisma.product.findMany({
      where: { slug: { startsWith: "demo-" } },
      select: {
        id: true,
        _count: { select: { orderItems: true } },
      },
    });
    const quickSaleRefs = await prisma.quickSaleItem.findMany({
      where: { productId: { in: candidates.map((c) => c.id) } },
      select: { productId: true },
    });
    const referencedIds = new Set(quickSaleRefs.map((q) => q.productId));
    const deletableIds = candidates
      .filter((c) => c._count.orderItems === 0 && !referencedIds.has(c.id))
      .map((c) => c.id);

    const deleted = deletableIds.length
      ? await prisma.product.deleteMany({ where: { id: { in: deletableIds } } })
      : { count: 0 };

    await prisma.auditLog.create({
      data: {
        actorId: actor.userId,
        action: "DEMO_PRODUCTS_DELETED",
        entityType: "Product",
        entityId: "bulk-demo",
        details: { deleted: deleted.count, skippedReferenced: candidates.length - deletableIds.length },
      },
    });

    invalidateCatalogCache();
    revalidateTag("products", "max");
    revalidatePath("/");
    revalidatePath("/shop");
    return NextResponse.json(
      {
        ok: true,
        deleted: deleted.count,
        skippedReferenced: candidates.length - deletableIds.length,
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
