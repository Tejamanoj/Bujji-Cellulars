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
 * Caches connectivity for 60 seconds to avoid unnecessary SELECT 1 roundtrips
 * under high concurrent load.
 */
export async function isDatabaseAvailable(): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    return false;
  }

  const now = performance.now();
  const ttl = globalForPrisma.dbReachable ? 60_000 : 15_000;
  if (
    globalForPrisma.dbCheckedAt &&
    now - globalForPrisma.dbCheckedAt < ttl &&
    typeof globalForPrisma.dbReachable === "boolean"
  ) {
    return globalForPrisma.dbReachable;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    globalForPrisma.dbReachable = true;
    globalForPrisma.dbCheckedAt = now;
    return true;
  } catch {
    globalForPrisma.dbReachable = false;
    globalForPrisma.dbCheckedAt = now;
    return false;
  }
}

export function resetDbConnectivityCache() {
  globalForPrisma.dbCheckedAt = 0;
  globalForPrisma.dbReachable = undefined;
}
