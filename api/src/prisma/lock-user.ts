import type { Prisma } from '../generated/prisma/client.js';

/**
 * Held until the transaction ends. Everything that creates, rotates or revokes the sessions,
 * mail tokens or password of a user takes this lock first. Without it, for example, revoking all
 * sessions could miss one that a login running at the same time has not committed yet.
 */
export async function lockUser(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
}
