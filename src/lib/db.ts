import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: {
        url: appendPoolParams(process.env.DATABASE_URL || ""),
      },
    },
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

function appendPoolParams(url: string): string {
  if (!url) return url;
  const separator = url.includes("?") ? "&" : "?";
  // connection_limit: max connections in pool (default was 2, now 20)
  // pool_timeout: seconds to wait for a connection before erroring (default 10)
  if (url.includes("connection_limit")) return url;
  return `${url}${separator}connection_limit=20&pool_timeout=30`;
}
