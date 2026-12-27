import { createHash, randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { HttpError } from "@/lib/api-helpers";

// Reuse the Order primary key. The human-readable bill number stays independent.
export function checkoutId(userId: string, key: string) {
  return "web_" + createHash("sha256").update(JSON.stringify([userId, key])).digest("hex");
}

type Variant = { id: string; isActive: boolean; name: string };
export async function holdVariant(tx: Prisma.TransactionClient, productId: string,
  variants: Variant[], variantId: string | undefined, quantity: number) {
  const active = variants.filter(v => v.isActive);
  const variant = active.find(v => v.id === variantId);
  if (!variant && (variantId || variants.length)) {
    throw new HttpError("Select an available product option before checkout.", 409);
  }
  if (!variant) return undefined;
  // The admin creates a placeholder for products with no real options.
  // Restocking these products changes Inventory, not the placeholder.
  if (active.length === 1 && variant.name === "Standard") return undefined;
  const held = await tx.productVariant.updateMany({
    where: { id: variant.id, productId, isActive: true, stockQuantity: { gte: quantity } },
    data: { stockQuantity: { decrement: quantity } },
  });
  if (!held.count) throw new HttpError("Not enough stock for " + variant.name + ". Review your cart.", 409);
  // Only these lines had variant stock deducted at reservation time.
  return "held_" + randomUUID();
}

export async function releaseVariant(tx: Prisma.TransactionClient,
  item: { id: string; variantId: string | null; quantity: number }) {
  if (!item.id.startsWith("held_") || !item.variantId) return;
  await tx.productVariant.update({
    where: { id: item.variantId }, data: { stockQuantity: { increment: item.quantity } },
  });
}
