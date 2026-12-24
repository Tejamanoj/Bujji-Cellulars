import { NextResponse } from "next/server";
import { getProductBySlug, listProducts } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const product = await getProductBySlug(slug);
    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 });
    }
    const relatedAll = await listProducts({ category: product.categorySlug });
    const related = relatedAll.filter((p) => p.id !== product.id).slice(0, 4);

    return NextResponse.json(
      { product, related },
      {
        headers: {
          "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60",
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
