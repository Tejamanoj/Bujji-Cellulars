import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { mutateLocalStore } from "@/lib/data/local-store";
import { invalidateCatalogCache } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = (await req.json()) as {
      sellingPrice?: number;
      stockQuantity?: number;
      isActive?: boolean;
      name?: string;
    };

    if (await isDatabaseAvailable()) {
      const updated = await prisma.$transaction(async (tx) => {
        if (typeof body.stockQuantity === "number" && body.stockQuantity >= 0) {
          const inv = await tx.inventory.findUnique({ where: { productId: id } });
          if (inv) {
            await tx.inventory.update({
              where: { id: inv.id },
              data: { stockQuantity: Math.floor(body.stockQuantity) },
            });
          }
        }
        return tx.product.update({
          where: { id },
          data: {
            ...(typeof body.sellingPrice === "number" && body.sellingPrice > 0
              ? { sellingPrice: body.sellingPrice }
              : {}),
            ...(typeof body.isActive === "boolean"
              ? { isActive: body.isActive }
              : {}),
            ...(typeof body.name === "string" && body.name.trim()
              ? { name: body.name.trim() }
              : {}),
          },
        });
      });

      await prisma.auditLog.create({
        data: {
          actorId: admin.userId,
          action: "PRODUCT_QUICK_UPDATED",
          entityType: "Product",
          entityId: id,
          details: body,
        },
      });
      invalidateCatalogCache();
      revalidateTag("products", "max");
      revalidatePath("/");
      revalidatePath("/shop");
      return NextResponse.json({ product: updated });
    }

    const updated = await mutateLocalStore((db) => {
      const prod = db.products.find((p) => p.id === id);
      if (!prod) throw new Error("Product not found.");
      if (typeof body.sellingPrice === "number" && body.sellingPrice > 0) {
        prod.sellingPrice = body.sellingPrice;
      }
      if (typeof body.stockQuantity === "number" && body.stockQuantity >= 0) {
        prod.stockQuantity = Math.floor(body.stockQuantity);
        prod.availabilityStatus =
          prod.stockQuantity <= 0
            ? "OUT_OF_STOCK"
            : prod.stockQuantity <= prod.lowStockThreshold
            ? "LOW_STOCK"
            : "IN_STOCK";
      }
      if (typeof body.isActive === "boolean") {
        prod.isActive = body.isActive;
      }
      if (typeof body.name === "string" && body.name.trim()) {
        prod.name = body.name.trim();
      }
      return prod;
    });

    return NextResponse.json({ product: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
