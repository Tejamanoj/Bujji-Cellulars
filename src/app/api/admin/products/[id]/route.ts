import { productInputSchema } from "@/lib/validations/schemas";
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
      originalPrice?: number | null;
      purchasePrice?: number | null;
      stockQuantity?: number;
      isActive?: boolean;
      name?: string;
      model?: string;
      brand?: string;
      categorySlug?: string;
      warrantyInfo?: string;
      description?: string;
      specifications?: Record<string, string>;
      imageUrl?: string;
      extraImages?: string[];
    };

    if (await isDatabaseAvailable()) {
      const updated = await prisma.$transaction(async (tx) => {
        if (typeof body.stockQuantity === "number" && body.stockQuantity >= 0) {
          const inv = await tx.inventory.findUnique({ where: { productId: id } });
          if (inv) {
            if (Math.floor(body.stockQuantity) < inv.reservedQuantity) {
              throw new Error(
                `Stock cannot drop below ${inv.reservedQuantity} reserved online order unit(s).`
              );
            }
            await tx.inventory.update({
              where: { id: inv.id },
              data: { stockQuantity: Math.floor(body.stockQuantity) },
            });
          }
        }

        let brandId: string | undefined;
        if (typeof body.brand === "string" && body.brand.trim()) {
          const brandName = body.brand.trim();
          const brandSlug = brandName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
          const b = await tx.brand.upsert({
            where: { slug: brandSlug },
            update: {},
            create: { name: brandName, slug: brandSlug },
            select: { id: true },
          });
          brandId = b.id;
        }

        let categoryId: string | undefined;
        if (typeof body.categorySlug === "string" && body.categorySlug.trim()) {
          const cat = await tx.category.findUnique({
            where: { slug: body.categorySlug.trim() },
            select: { id: true },
          });
          if (cat) categoryId = cat.id;
        }

        if (typeof body.imageUrl === "string" && body.imageUrl.trim()) {
          const allUrls = Array.from(
            new Set([body.imageUrl.trim(), ...(body.extraImages || []).map((u) => u.trim()).filter(Boolean)])
          ).slice(0, 12);
          await tx.productImage.deleteMany({ where: { productId: id } });
          await tx.productImage.createMany({
            data: allUrls.map((url, idx) => ({
              productId: id,
              url,
              altText: body.name?.trim() || "Product image",
              sortOrder: idx,
            })),
          });
        }

        return tx.product.update({
          where: { id },
          data: {
            ...(typeof body.sellingPrice === "number" && body.sellingPrice > 0
              ? { sellingPrice: body.sellingPrice }
              : {}),
            ...(body.originalPrice === null || (typeof body.originalPrice === "number" && body.originalPrice > 0)
              ? { originalPrice: body.originalPrice }
              : {}),
            ...(typeof body.purchasePrice === "number" && body.purchasePrice >= 0
              ? { purchasePrice: body.purchasePrice }
              : body.purchasePrice === null
              ? { purchasePrice: null }
              : {}),
            ...(typeof body.isActive === "boolean"
              ? { isActive: body.isActive }
              : {}),
            ...(typeof body.name === "string" && body.name.trim()
              ? { name: body.name.trim() }
              : {}),
            ...(typeof body.model === "string" && body.model.trim()
              ? { model: body.model.trim() }
              : {}),
            ...(typeof body.warrantyInfo === "string" && body.warrantyInfo.trim()
              ? { warrantyInfo: body.warrantyInfo.trim() }
              : {}),
            ...(typeof body.description === "string" && body.description.trim()
              ? { description: body.description.trim() }
              : {}),
            ...(body.specifications ? { specifications: body.specifications } : {}),
            ...(brandId ? { brandId } : {}),
            ...(categoryId ? { categoryId } : {}),
          },
          select: {
            id: true,
            name: true,
            sellingPrice: true,
            isActive: true,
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

// Editing catalog information must never write a stale inventory snapshot.
export async function PUT(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const input = productInputSchema.parse({ ...await req.json(), stockQuantity: 0 });
    const { name, model, description, sellingPrice, originalPrice, warrantyInfo, specifications } = input;
    const urls = [...new Set([input.imageUrl, ...(input.extraImages ?? [])])];
    const slug = input.brand.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (!slug) return NextResponse.json({error:"Enter a valid brand."},{status:400});
    if (!await isDatabaseAvailable()) {
      return NextResponse.json({error:"Database unavailable. Edit was not saved."},{status:503});
    }
    const product = await prisma.$transaction(async tx => {
      const category = await tx.category.findUniqueOrThrow({where:{slug:input.categorySlug}});
      const brand = await tx.brand.upsert({
        where:{slug}, update:{}, create:{slug,name:input.brand},
      });
      const result = await tx.product.update({
        where:{id},
        data:{
          name, model, description, sellingPrice, originalPrice, warrantyInfo, specifications,
          categoryId:category.id, brandId:brand.id, isActive:input.isActive,
          ...(input.purchasePrice != null ? {purchasePrice:input.purchasePrice} : {}),
          images:{deleteMany:{}, create:urls.map((url,sortOrder)=>({url,sortOrder,altText:name}))},
        },
        select:{id:true,slug:true},
      });
      await tx.auditLog.create({data:{
        actorId:admin.userId,action:"PRODUCT_UPDATED",entityType:"Product",entityId:id,
      }});
      return result;
    });
    invalidateCatalogCache();
    revalidateTag("products",{expire:0});
    revalidatePath("/products/"+product.slug);
    revalidatePath("/shop");
    revalidatePath("/");
    return NextResponse.json({product});
  } catch (error) {
    return handleApiError(error);
  }
}
