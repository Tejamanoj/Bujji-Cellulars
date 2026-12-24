import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { createCategorySchema } from "@/lib/validations/schemas";
import { createCategoryAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();
    const parsed = createCategorySchema.parse(body);
    const category = await createCategoryAdmin(parsed, admin.userId);
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
