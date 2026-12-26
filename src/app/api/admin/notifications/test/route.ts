import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { sendTestPushToUser } from "@/lib/notifications/admin-notify";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = (await req.json().catch(() => ({}))) as { mode?: "badge" | "push" };
    const result = await sendTestPushToUser(admin.userId, {
      badgeTest: body.mode === "badge",
    });
    if (!result.vapidConfigured) {
      return NextResponse.json(
        {
          error:
            "VAPID push keys are not configured yet on the server. Add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.",
        },
        { status: 503, headers: NO_STORE }
      );
    }
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    return handleApiError(error);
  }
}
