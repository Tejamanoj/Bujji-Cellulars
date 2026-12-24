import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { adminRepairUpdateSchema } from "@/lib/validations/schemas";
import { updateRepairAdmin } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await req.json();
    const parsed = adminRepairUpdateSchema.parse(body);
    const repair = await updateRepairAdmin(id, parsed, admin.userId);
    return NextResponse.json({ repair });
  } catch (error) {
    return handleApiError(error);
  }
}
