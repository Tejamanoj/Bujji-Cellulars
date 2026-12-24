import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { customizationCreateSchema } from "@/lib/validations/schemas";
import { createCustomization } from "@/lib/data/store-service";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const session = await getSessionUser();
    const body = await req.json();
    const parsed = customizationCreateSchema.parse(body);
    const customization = await createCustomization(parsed, session?.userId);
    return NextResponse.json({ customization }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
