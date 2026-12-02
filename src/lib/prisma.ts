import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

/**
 * Normalise l'URL PostgreSQL pour les environnements serverless (Netlify / AWS Lambda)
 * qui ne supportent pas l'IPv6 vers db.<ref>.supabase.co:5432, en basculant vers
 * le pooler IPv4 Supavisor (port 6543, pgbouncer=true) si nécessaire.
 */
function resolveDatabaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;

  try {
    const match = raw.match(/^postgres(?:ql)?:\/\/([^:]+):([^@]+)@db\.([a-z0-9]+)\.supabase\.co(?::(\d+))?\/([^?]+)(?:\?(.*))?$/i);
    if (match && process.env.NODE_ENV === "production") {
      const [, user, pass, ref, , dbName] = match;
      const poolerUser = user.includes(".") ? user : `${user}.${ref}`;
      return `postgresql://${poolerUser}:${pass}@aws-0-eu-central-1.pooler.supabase.com:6543/${dbName}?pgbouncer=true`;
    }
  } catch (e) {}

  return raw;
}

const resolvedUrl = resolveDatabaseUrl();

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(resolvedUrl ? { datasources: { db: { url: resolvedUrl } } } : {}),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
