import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth";
import { isDatabaseAvailable, prisma } from "@/lib/db";
import { verifyTotpToken } from "@/lib/security/totp";
import { handleApiError } from "@/lib/api-helpers";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

function computeNextIst2AmIso(): string {
  // 2:00 AM IST = 20:30 UTC daily
  const now = new Date();
  const next = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 20, 30, 0, 0)
  );
  if (next.getTime() <= now.getTime()) {
    next.setUTCDate(next.getUTCDate() + 1);
  }
  return next.toISOString();
}

export async function GET() {
  try {
    await requireSuperAdmin();
    if (!(await isDatabaseAvailable())) {
      return NextResponse.json(
        { error: "Database unavailable." },
        { status: 503, headers: NO_STORE }
      );
    }

    const runs = await prisma.backupRun.findMany({
      orderBy: { startedAt: "desc" },
      take: 30,
    });

    const lastSuccess = runs.find((r) => r.status === "SUCCESS") ?? null;
    const recentFailures = runs.filter((r) => r.status === "FAILED").slice(0, 5);

    return NextResponse.json(
      {
        lastSuccess,
        recentFailures,
        history: runs,
        nextScheduledAt: computeNextIst2AmIso(),
        scheduleLabel: "Daily at 2:00 AM IST (AES-256-GCM → Google Drive)",
        manualDispatchConfigured: Boolean(
          process.env.GITHUB_BACKUP_DISPATCH_TOKEN && process.env.GITHUB_REPO_SLUG
        ),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

const triggerSchema = z.object({
  mfaCode: z.string().trim().min(6).max(12),
});

export async function POST(req: Request) {
  try {
    const admin = await requireSuperAdmin();
    const body = await req.json();
    const { mfaCode } = triggerSchema.parse(body);

    const dbAdmin = await prisma.user.findUnique({
      where: { id: admin.userId },
      select: { mfaEnabled: true, mfaSecret: true },
    });
    if (!dbAdmin?.mfaEnabled || !dbAdmin.mfaSecret) {
      return NextResponse.json(
        { error: "Enable TOTP MFA before triggering manual backups." },
        { status: 403, headers: NO_STORE }
      );
    }
    if (!verifyTotpToken(dbAdmin.mfaSecret, mfaCode)) {
      return NextResponse.json(
        { error: "Invalid 6-digit authenticator code." },
        { status: 401, headers: NO_STORE }
      );
    }

    const token = process.env.GITHUB_BACKUP_DISPATCH_TOKEN;
    const repo = process.env.GITHUB_REPO_SLUG;
    if (!token || !repo) {
      return NextResponse.json(
        {
          error:
            "Manual backup dispatch is not yet configured. Connect GitHub Actions secrets first.",
        },
        { status: 503, headers: NO_STORE }
      );
    }

    const dispatchRes = await fetch(
      `https://api.github.com/repos/${repo}/actions/workflows/db-backup.yml/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ref: "main",
          inputs: { triggered_by: admin.userId },
        }),
      }
    );

    if (!dispatchRes.ok) {
      return NextResponse.json(
        { error: `GitHub backup trigger failed (HTTP ${dispatchRes.status}).` },
        { status: 502, headers: NO_STORE }
      );
    }

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "MANUAL_BACKUP_TRIGGERED",
        entityType: "BackupRun",
        entityId: "dispatch",
      },
    });

    return NextResponse.json(
      { ok: true, message: "Encrypted backup job queued in GitHub Actions." },
      { headers: NO_STORE }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
