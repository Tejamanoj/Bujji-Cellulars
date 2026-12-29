import { revalidateTag, revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { productInputSchema } from "@/lib/validations/schemas";
import {
  createProductAdmin, getCategories, listProducts,
  deleteProductAdmin,
} from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = productInputSchema.parse(body);
    const product = await createProductAdmin(parsed, admin.userId);
    revalidateTag("products", { expire: 0 });
    revalidatePath("/");
    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(req: Request) {
  try {
    const admin = await requireAdmin();
    const { searchParams } = new URL(req.url);
    const productId = searchParams.get("id");
    if (!productId) {
      return NextResponse.json({ error: "Product id required." }, { status: 400 });
    }
    await deleteProductAdmin(productId, admin.userId);
    revalidateTag("products", { expire: 0 });
    revalidatePath("/");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function GET() {
  try {
    await requireAdmin();
    const [products, categories] = await Promise.all([
      listProducts({ includeInactive: true }), getCategories(),
    ]);
    return NextResponse.json({ products, categories }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
