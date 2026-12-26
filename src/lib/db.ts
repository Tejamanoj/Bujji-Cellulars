import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  dbReachable?: boolean;
  dbCheckedAt?: number;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Checks whether PostgreSQL is configured and reachable.
 * - Retries once on cold-start/transient failures before marking unreachable.
 * - Caches healthy status for 60s to avoid extra SELECT 1 roundtrips.
 * - Caches unreachable status briefly (3s in production) so transient Neon
 *   wakeups recover immediately instead of failing subsequent requests.
 */
let checking: Promise<boolean> | undefined;

export function isDatabaseAvailable(): Promise<boolean> {
  checking ??= checkConnection().finally(() => { checking = undefined; });
  return checking;
}

async function checkConnection(): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    console.error("[db] DATABASE_URL environment variable is not configured.");
    return false;
  }

  const now = performance.now();
  const ttl = globalForPrisma.dbReachable
    ? 60_000
    : process.env.NODE_ENV === "production"
    ? 3_000
    : 15_000;

  if (
    globalForPrisma.dbCheckedAt &&
    now - globalForPrisma.dbCheckedAt < ttl &&
    typeof globalForPrisma.dbReachable === "boolean"
  ) {
    return globalForPrisma.dbReachable;
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      globalForPrisma.dbReachable = true;
      globalForPrisma.dbCheckedAt = performance.now();
      return true;
    } catch (err) {
      const code =
        err && typeof err === "object" && "code" in err
          ? String((err as { code?: unknown }).code)
          : "UNKNOWN";
      console.error(`[db] Connectivity check attempt ${attempt} failed (code=${code}).`);
      if (attempt === 1) {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }

  globalForPrisma.dbReachable = false;
  globalForPrisma.dbCheckedAt = performance.now();
  return false;
}

export function markDatabaseHealthy() {
  globalForPrisma.dbReachable = true;
  globalForPrisma.dbCheckedAt = performance.now();
}

export function resetDbConnectivityCache() {
  globalForPrisma.dbCheckedAt = 0;
  globalForPrisma.dbReachable = undefined;
}
