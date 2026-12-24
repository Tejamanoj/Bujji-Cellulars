import { NextResponse } from "next/server";
import { validateAndStoreImage } from "@/lib/security/uploads";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { handleApiError } from "@/lib/api-helpers";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const limit = checkRateLimit(`upload:${ip}`, 20, 60_000);
    if (!limit.allowed) {
      return NextResponse.json(
        { error: "Upload rate limit reached. Please wait a minute." },
        { status: 429 }
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const folder = String(formData.get("folder") || "customizations");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a valid image file." },
        { status: 400 }
      );
    }

    const stored = await validateAndStoreImage(file, folder);
    return NextResponse.json(stored, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
