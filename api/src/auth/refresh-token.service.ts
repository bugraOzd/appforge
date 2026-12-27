import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { ClientInfo } from '../common/client-info.js';
import { createToken, hashToken } from '../common/opaque-token.js';
import type { Prisma, User } from '../generated/prisma/client.js';
import { lockUser } from '../prisma/lock-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { Session } from './access-token.service.js';

export const REFRESH_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export interface IssuedToken extends Session {
  /** The plain token. It goes into the cookie and nowhere else. */
  token: string;
}

@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Starts a new family. Called once per login, with the user whose password was just checked.
   * Returns null when the account was deactivated or got another password in the meantime.
   */
  async startFamily(
    { id: userId, passwordHash }: Pick<User, 'id' | 'passwordHash'>,
    client: ClientInfo,
  ): Promise<IssuedToken | null> {
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const unchanged = await tx.user.count({
        where: { id: userId, passwordHash, isActive: true },
      });
      if (!unchanged) return null;
      return (await this.create(tx, { userId, familyId: randomUUID() }, client)).issued;
    });
  }

  /**
   * Exchanges a token for its successor. Returns null when the token is not usable. A token that
   * was already exchanged revokes its whole family, because two parties hold it.
   */
  async rotate(token: string, client: ClientInfo): Promise<IssuedToken | null> {
    // The lookup compares SHA-256 hashes, so its timing says nothing useful about a token.
    const tokenHash = hashToken(token);
    const known = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });
    if (!known) return null;

    // The callback returns null instead of throwing, so that a revocation is committed.
    return this.prisma.$transaction(async (tx) => {
      await lockUser(tx, known.userId);
      // Read again: another request may have used the token before this one got the lock.
      const current = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { select: { isActive: true } } },
      });
      if (!current) return null;
      const { userId, familyId } = current;

      if (current.replacedById) {
        await this.revoke(tx, { familyId });
        await this.audit.record(
          { event: 'refresh_token_reuse', userId, client, metadata: { familyId } },
          tx,
        );
        return null;
      }
      if (current.revokedAt || current.expiresAt <= new Date()) return null;
      if (!current.user.isActive) {
        await this.revoke(tx, { familyId });
        return null;
      }
      return this.replace(tx, current, client);
    });
  }

  /**
   * Replaces the active token of a session without seeing it: the refresh cookie only reaches
   * the refresh endpoint. Returns null when the session has ended. Needs the user lock.
   */
  async rotateSession(
    tx: Prisma.TransactionClient,
    { userId, familyId }: Session,
    client: ClientInfo,
  ): Promise<IssuedToken | null> {
    const current = await tx.refreshToken.findFirst({
      where: { userId, familyId, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    return current && this.replace(tx, current, client);
  }

  /** Whether a session can still be used: not ended, not expired, and its user is active. */
  async isActive({ userId, familyId }: Session): Promise<boolean> {
    const token = await this.prisma.refreshToken.findFirst({
      where: {
        userId,
        familyId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { id: true },
    });
    return token !== null;
  }

  /** Logout. Does nothing when the session has ended already. */
  async endSession({ userId, familyId }: Session, client: ClientInfo): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const ended = await this.revoke(tx, { familyId });
      if (ended) await this.audit.record({ event: 'logout', userId, client }, tx);
    });
  }

  /** Ends all sessions of a user, or all but one. Needs the user lock. */
  async revokeAll(
    tx: Prisma.TransactionClient,
    userId: string,
    exceptFamilyId?: string,
  ): Promise<void> {
    await this.revoke(tx, { userId, familyId: { not: exceptFamilyId } });
  }

  /** Returns whether there was anything to revoke. */
  private async revoke(
    tx: Prisma.TransactionClient,
    where: Prisma.RefreshTokenWhereInput,
  ): Promise<boolean> {
    const { count } = await tx.refreshToken.updateMany({
      where: { ...where, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count > 0;
  }

  private async replace(
    tx: Prisma.TransactionClient,
    { id, ...session }: Session & { id: string },
    client: ClientInfo,
  ): Promise<IssuedToken> {
    const next = await this.create(tx, session, client);
    await tx.refreshToken.update({
      where: { id },
      data: { revokedAt: new Date(), replacedById: next.id },
    });
    return next.issued;
  }

  private async create(
    tx: Prisma.TransactionClient,
    { userId, familyId }: Session,
    client: ClientInfo,
  ): Promise<{ id: string; issued: IssuedToken }> {
    const { token, tokenHash } = createToken();
    const expiresAt = new Date(Date.now() + REFRESH_LIFETIME_MS);
    const { id } = await tx.refreshToken.create({
      data: { userId, familyId, tokenHash, expiresAt, ...client },
    });
    return { id, issued: { token, userId, familyId } };
  }
}
