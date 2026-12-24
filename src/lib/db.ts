import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  dbReachable?: boolean;
  dbCheckedAt?: number;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/**
 * Checks whether PostgreSQL is configured and reachable.
 * Caches negative connectivity for 15 seconds to avoid blocking requests on TCP timeouts
 * when running local previews without a live PostgreSQL container.
 */
export async function isDatabaseAvailable(): Promise<boolean> {
  if (!process.env.DATABASE_URL) {
    return false;
  }

  const now = Date.now();
  if (
    globalForPrisma.dbCheckedAt &&
    now - globalForPrisma.dbCheckedAt < 15_000 &&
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
