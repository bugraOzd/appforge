import { Injectable } from '@nestjs/common';
import { createToken, hashToken } from '../common/opaque-token.js';
import type { EmailTokenType, Prisma } from '../generated/prisma/client.js';
import { lockUser } from '../prisma/lock-user.js';
import { PrismaService } from '../prisma/prisma.service.js';

const MINUTE_MS = 60_000;

const LIFETIME_MS: Record<EmailTokenType, number> = {
  VERIFY: 24 * 60 * MINUTE_MS,
  RESET: 30 * MINUTE_MS,
};

/** An account gets at most one mail of the same kind in this time. */
export const MAIL_COOLDOWN_MS = MINUTE_MS;

/** Single-use tokens that are sent by mail. */
@Injectable()
export class EmailTokenService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Creates a token and invalidates older ones of the same type. Returns null, and leaves the
   * older one valid, when the last token of this type is younger than the cooldown.
   */
  async issue(userId: string, type: EmailTokenType): Promise<string | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const now = Date.now();
      const recent = await tx.emailToken.count({
        where: { userId, type, createdAt: { gt: new Date(now - MAIL_COOLDOWN_MS) } },
      });
      if (recent) return null;

      const { token, tokenHash } = createToken();
      await tx.emailToken.deleteMany({ where: { userId, type } });
      await tx.emailToken.create({
        data: {
          userId,
          type,
          tokenHash,
          createdAt: new Date(now),
          expiresAt: new Date(now + LIFETIME_MS[type]),
        },
      });
      return token;
    });
  }

  /** Whether `consume` would accept the token now. Use it to avoid expensive work for a bad one. */
  async isUsable(token: string, type: EmailTokenType): Promise<boolean> {
    return (await this.prisma.emailToken.count({ where: usable(token, type) })) > 0;
  }

  /**
   * Marks a token as used and returns its user, or null when it is not usable. Only one of
   * several simultaneous calls succeeds. Takes the user lock.
   */
  async consume(
    tx: Prisma.TransactionClient,
    token: string,
    type: EmailTokenType,
  ): Promise<string | null> {
    const where = usable(token, type);
    const found = await tx.emailToken.findFirst({ where });
    if (!found) return null;
    await lockUser(tx, found.userId);
    const { count } = await tx.emailToken.updateMany({ where, data: { usedAt: new Date() } });
    return count > 0 ? found.userId : null;
  }

  /** Invalidates every token of a type that was not used yet. Needs the user lock. */
  async revokeAll(
    tx: Prisma.TransactionClient,
    userId: string,
    type: EmailTokenType,
  ): Promise<void> {
    await tx.emailToken.deleteMany({ where: { userId, type, usedAt: null } });
  }
}

const usable = (token: string, type: EmailTokenType) =>
  ({
    tokenHash: hashToken(token),
    type,
    usedAt: null,
    expiresAt: { gt: new Date() },
    user: { isActive: true },
  }) satisfies Prisma.EmailTokenWhereInput;
