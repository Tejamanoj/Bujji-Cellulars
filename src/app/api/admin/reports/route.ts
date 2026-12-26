import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { isDatabaseAvailable } from "@/lib/db";
import {
  generateBusinessReport,
  type ReportPreset,
} from "@/lib/reports/business-reports";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(req: Request) {
  try {
    await requireAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const { searchParams } = new URL(req.url);
    const rawPreset = searchParams.get("preset") || "month";
    const allowedPresets: ReportPreset[] = [
      "today",
      "week",
      "month",
      "year",
      "custom",
    ];
    const preset: ReportPreset = allowedPresets.includes(rawPreset as ReportPreset)
      ? (rawPreset as ReportPreset)
      : "month";

    const report = await generateBusinessReport(
      preset,
      searchParams.get("from"),
      searchParams.get("to")
    );
    return NextResponse.json(report, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
