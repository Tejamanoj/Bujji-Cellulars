import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { emitAdminNotification } from "@/lib/notifications/admin-notify";
import { handleApiError } from "@/lib/api-helpers";

const callbackSchema = z.object({
  triggerType: z.enum(["SCHEDULED", "MANUAL"]),
  status: z.enum(["SUCCESS", "FAILED"]),
  retentionTier: z.enum(["DAILY", "MONTHLY"]).default("DAILY"),
  storageProvider: z.string().default("GOOGLE_DRIVE"),
  externalFileId: z.string().optional().nullable(),
  fileName: z.string().optional().nullable(),
  sizeBytes: z.number().int().nonnegative().optional().nullable(),
  checksumSha256: z.string().optional().nullable(),
  encryptionAlg: z.string().default("AES-256-GCM"),
  errorMessage: z.string().max(400).optional().nullable(),
  startedAt: z.string().optional(),
  completedAt: z.string().optional(),
  triggeredById: z.string().optional().nullable(),
});

export function verifyBackupSignature(
  rawBody: string,
  signatureHex: string | null,
  secret: string | undefined
): boolean {
  if (!secret || !signatureHex) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signatureHex, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: Request) {
  try {
    const secret = process.env.BACKUP_CALLBACK_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: "Backup webhook secret is not configured." },
        { status: 503 }
      );
    }

    const rawBody = await req.text();
    const signature = req.headers.get("x-backup-signature");
    if (!verifyBackupSignature(rawBody, signature, secret)) {
      return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
    }

    const parsed = callbackSchema.parse(JSON.parse(rawBody));

    const run = await prisma.backupRun.create({
      data: {
        triggerType: parsed.triggerType,
        status: parsed.status,
        retentionTier: parsed.retentionTier,
        storageProvider: parsed.storageProvider,
        externalFileId: parsed.externalFileId ?? null,
        fileName: parsed.fileName ?? null,
        sizeBytes: parsed.sizeBytes ?? null,
        checksumSha256: parsed.checksumSha256 ?? null,
        encryptionAlg: parsed.encryptionAlg,
        errorMessage: parsed.errorMessage ?? null,
        triggeredById: parsed.triggeredById ?? null,
        startedAt: parsed.startedAt ? new Date(parsed.startedAt) : new Date(),
        completedAt: parsed.completedAt ? new Date(parsed.completedAt) : new Date(),
      },
    });

    void emitAdminNotification({
      category: "BACKUP",
      title:
        parsed.status === "SUCCESS"
          ? `Database Backup Succeeded (${parsed.retentionTier})`
          : `Database Backup Failed (${parsed.retentionTier})`,
      message:
        parsed.status === "SUCCESS"
          ? `${parsed.fileName || "Encrypted dump"} (${Math.round((parsed.sizeBytes ?? 0) / 1024)} KB) stored securely.`
          : parsed.errorMessage || "Encrypted backup job failed. Check GitHub Actions logs.",
      genericTitle:
        parsed.status === "SUCCESS" ? "Backup Completed" : "Backup Alert",
      genericBody:
        parsed.status === "SUCCESS"
          ? "Daily encrypted database backup completed successfully."
          : "An automated database backup failed. Sign in to review.",
      referenceId: run.id,
      targetUrl: "/admin/settings",
      dedupeKey: `backup:${run.id}`,
    });

    return NextResponse.json({ ok: true, id: run.id });
  } catch (error) {
    return handleApiError(error);
  }
}
