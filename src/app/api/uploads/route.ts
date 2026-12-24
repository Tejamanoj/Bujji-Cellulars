import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  PRIVATE_UPLOAD_FOLDERS,
  validateAndStoreImage,
} from "@/lib/security/uploads";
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

    const user = await getSessionUser();
    if (PRIVATE_UPLOAD_FOLDERS.has(folder) && !user) {
      return NextResponse.json(
        { error: "Please sign in before uploading payment or repair images." },
        { status: 401 }
      );
    }
    if (folder === "products" && user?.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Only administrators can upload product images." },
        { status: 403 }
      );
    }

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please attach a valid image file." },
        { status: 400 }
      );
    }

    const stored = await validateAndStoreImage(file, folder, user?.userId);
    return NextResponse.json(stored, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
