import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAdminFullState } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function GET(req: Request) {
  try {
    await requireAdmin();
    const scope = new URL(req.url).searchParams.get("scope");
    if (scope === "inventory" || scope === "repairs" || scope === "orders" || scope === "customers" || scope === "products") {
      const result = await getAdminFullState(scope);
      const payload =
        scope === "inventory"
          ? { products: result.products, inventoryTransactions: result.inventoryTransactions }
          : scope === "products"
            ? { products: result.products, categories: result.categories }
            : { [scope]: result[scope] };
      return NextResponse.json(payload, { headers: { "Cache-Control": "private, no-store" } });
    }
    const state = await getAdminFullState();
    return NextResponse.json(state);
  } catch (error) {
    return handleApiError(error);
  }
}
