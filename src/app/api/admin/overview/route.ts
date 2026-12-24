import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { getAdminFullState } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function GET() {
  try {
    await requireAdmin();
    const state = await getAdminFullState();
    return NextResponse.json(state);
  } catch (error) {
    return handleApiError(error);
  }
}
