import { PrismaClient } from "@prisma/client";
import { emitCommentsChanged, emitInboxChanged } from "@/lib/pusher-server";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

type Ids = { workspaceId?: unknown; conversationId?: unknown } | null | undefined;
const str = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/**
 * Every stored message (customer, AI, agent, Page echo, comment DM) and every comment change
 * sends a live event, so an open inbox / comments page updates without a reload.
 * The ids come from the returned row, or from the write's data when a `select` left them out.
 */
function withLiveEvents(base: PrismaClient): PrismaClient {
  return base.$extends({
    query: {
      message: {
        async create({ args, query }) {
          const row = await query(args);
          const r = row as Ids;
          const d = args.data as Ids;
          const workspaceId = str(r?.workspaceId) ?? str(d?.workspaceId);
          const conversationId = str(r?.conversationId) ?? str(d?.conversationId);
          if (workspaceId && conversationId) emitInboxChanged(workspaceId, conversationId);
          return row;
        },
      },
      comment: {
        async create({ args, query }) {
          const row = await query(args);
          const workspaceId = str((row as Ids)?.workspaceId) ?? str((args.data as Ids)?.workspaceId);
          if (workspaceId) emitCommentsChanged(workspaceId);
          return row;
        },
        async update({ args, query }) {
          const row = await query(args);
          const workspaceId = str((row as Ids)?.workspaceId);
          if (workspaceId) emitCommentsChanged(workspaceId);
          return row;
        },
      },
    },
  }) as unknown as PrismaClient;
}

/** Singleton Prisma client (re-used across hot reloads in development). */
export const prisma: PrismaClient =
  globalForPrisma.prisma ??
  withLiveEvents(
    new PrismaClient({
      log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
    }),
  );

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** True when a Prisma error is a unique-constraint violation (P2002). */
export function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}
