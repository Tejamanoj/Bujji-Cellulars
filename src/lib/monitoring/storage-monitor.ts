import { prisma } from "@/lib/db";
import { emitAdminNotification } from "@/lib/notifications/admin-notify";

const NEON_FREE_LIMIT_BYTES = 512 * 1024 * 1024; // 512 MB Free tier
const CLOUDINARY_DEFAULT_LIMIT_BYTES = 25 * 1024 * 1024 * 1024; // 25 GB / 25 credits approx indicator
const ALERT_THRESHOLDS = [70, 85, 95] as const;

export interface ProviderUsageSnapshot {
  provider: "NEON" | "CLOUDINARY";
  available: boolean;
  usedBytes: number;
  limitBytes: number;
  percentUsed: number;
  note?: string;
}

async function getNeonStorageUsage(): Promise<ProviderUsageSnapshot> {
  try {
    const rows = await prisma.$queryRaw<{ size_bytes: bigint }[]>`
      SELECT pg_database_size(current_database()) AS size_bytes
    `;
    const usedBytes = Number(rows[0]?.size_bytes ?? BigInt(0));
    const percentUsed = Math.min(
      100,
      Number(((usedBytes / NEON_FREE_LIMIT_BYTES) * 100).toFixed(1))
    );
    return {
      provider: "NEON",
      available: true,
      usedBytes,
      limitBytes: NEON_FREE_LIMIT_BYTES,
      percentUsed,
    };
  } catch {
    return {
      provider: "NEON",
      available: false,
      usedBytes: 0,
      limitBytes: NEON_FREE_LIMIT_BYTES,
      percentUsed: 0,
      note: "Unable to query database size right now.",
    };
  }
}

async function getCloudinaryStorageUsage(): Promise<ProviderUsageSnapshot> {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) {
    return {
      provider: "CLOUDINARY",
      available: false,
      usedBytes: 0,
      limitBytes: CLOUDINARY_DEFAULT_LIMIT_BYTES,
      percentUsed: 0,
      note: "Cloudinary API credentials not configured.",
    };
  }

  try {
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString("base64");
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/usage`,
      {
        headers: { Authorization: `Basic ${auth}` },
        cache: "no-store",
      }
    );
    if (!res.ok) {
      return {
        provider: "CLOUDINARY",
        available: false,
        usedBytes: 0,
        limitBytes: CLOUDINARY_DEFAULT_LIMIT_BYTES,
        percentUsed: 0,
        note: `Cloudinary usage API returned HTTP ${res.status}.`,
      };
    }
    const data = (await res.json()) as {
      storage?: { usage?: number };
      credits?: { usage?: number; limit?: number; used_percent?: number };
    };
    const usedBytes = Number(data.storage?.usage ?? 0);
    const creditsUsedPct =
      typeof data.credits?.used_percent === "number"
        ? Number(data.credits.used_percent.toFixed(1))
        : Number(((usedBytes / CLOUDINARY_DEFAULT_LIMIT_BYTES) * 100).toFixed(1));
    return {
      provider: "CLOUDINARY",
      available: true,
      usedBytes,
      limitBytes: CLOUDINARY_DEFAULT_LIMIT_BYTES,
      percentUsed: Math.min(100, creditsUsedPct),
      note:
        typeof data.credits?.usage === "number" &&
        typeof data.credits?.limit === "number"
          ? `Credits: ${data.credits.usage.toFixed(2)} / ${data.credits.limit}`
          : undefined,
    };
  } catch {
    return {
      provider: "CLOUDINARY",
      available: false,
      usedBytes: 0,
      limitBytes: CLOUDINARY_DEFAULT_LIMIT_BYTES,
      percentUsed: 0,
      note: "Cloudinary usage API could not be reached.",
    };
  }
}

async function evaluateThresholdAlerts(snapshot: ProviderUsageSnapshot) {
  if (!snapshot.available) return;
  for (const threshold of ALERT_THRESHOLDS) {
    try {
      const existing = await prisma.storageAlertState.findUnique({
        where: {
          provider_thresholdPercent: {
            provider: snapshot.provider,
            thresholdPercent: threshold,
          },
        },
      });

      if (snapshot.percentUsed >= threshold) {
        if (!existing || existing.resolvedAt !== null) {
          await prisma.storageAlertState.upsert({
            where: {
              provider_thresholdPercent: {
                provider: snapshot.provider,
                thresholdPercent: threshold,
              },
            },
            update: {
              lastUsedBytes: BigInt(Math.round(snapshot.usedBytes)),
              limitBytes: BigInt(Math.round(snapshot.limitBytes)),
              alertedAt: new Date(),
              resolvedAt: null,
            },
            create: {
              provider: snapshot.provider,
              thresholdPercent: threshold,
              lastUsedBytes: BigInt(Math.round(snapshot.usedBytes)),
              limitBytes: BigInt(Math.round(snapshot.limitBytes)),
            },
          });

          void emitAdminNotification({
            category: "STORAGE",
            title: `${snapshot.provider} Storage at ${snapshot.percentUsed}%`,
            message: `Crossed the ${threshold}% free-tier threshold. Review retention or backups.`,
            genericTitle: "Storage Warning Alert",
            genericBody: `Store storage crossed the ${threshold}% threshold. Sign in to review.`,
            referenceId: `${snapshot.provider}-${threshold}`,
            targetUrl: "/admin/settings",
            dedupeKey: `storage:${snapshot.provider}:${threshold}:${new Date().toISOString().slice(0, 10)}`,
          });
        }
      } else if (existing && existing.resolvedAt === null) {
        await prisma.storageAlertState.update({
          where: { id: existing.id },
          data: { resolvedAt: new Date() },
        });
      }
    } catch {
      // Non-blocking if migration not yet applied
    }
  }
}

export async function getStorageMonitoringSnapshot(): Promise<{
  neon: ProviderUsageSnapshot;
  cloudinary: ProviderUsageSnapshot;
  checkedAt: string;
}> {
  const [neon, cloudinary] = await Promise.all([
    getNeonStorageUsage(),
    getCloudinaryStorageUsage(),
  ]);

  await Promise.all([
    evaluateThresholdAlerts(neon),
    evaluateThresholdAlerts(cloudinary),
  ]);

  return {
    neon,
    cloudinary,
    checkedAt: new Date().toISOString(),
  };
}
