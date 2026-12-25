import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { inventoryAdjustSchema } from "@/lib/validations/schemas";
import { adjustInventoryAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = inventoryAdjustSchema.parse(body);
    const result = await adjustInventoryAdmin(parsed, admin.userId);
    revalidateTag("products", "max");
    revalidatePath("/");
    revalidatePath("/shop");
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
