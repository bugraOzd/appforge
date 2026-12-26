import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../audit/audit.service.js';
import type { ClientInfo } from '../../common/client-info.js';
import type { Prisma, User } from '../../generated/prisma/client.js';
import { lockUser } from '../../prisma/lock-user.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { isUniqueViolation } from '../../prisma/unique-violation.js';
import { DISPLAY_NAME_MAX } from '../../users/users.dto.js';
import { AccessTokenService, type Session } from '../access-token.service.js';
import { emailSchema } from '../auth.dto.js';
import type { SessionTokens } from '../auth.service.js';
import { EmailTokenService } from '../email-token.service.js';
import { RefreshTokenService } from '../refresh-token.service.js';
import { OAuthClient } from './oauth-client.js';
import type { OAuthIdentity } from './oauth-provider.js';

export type RefusalReason =
  | 'cancelled'
  | 'invalid_state'
  | 'provider_error'
  | 'email_not_verified'
  | 'inactive'
  | 'other_account_linked'
  | 'account_changed';

export type OAuthLoginResult = { tokens: SessionTokens } | { refused: RefusalReason };

type Resolved = { user: User } | { refused: RefusalReason; userId?: string };

/** Connects provider identities with local accounts. */
@Injectable()
export class OAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly oauth: OAuthClient,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly emailTokens: EmailTokenService,
    private readonly audit: AuditService,
  ) {}

  async login(
    provider: string,
    identity: OAuthIdentity,
    client: ClientInfo,
  ): Promise<OAuthLoginResult> {
    const resolved = await this.resolveUser(provider, identity, client);
    if ('refused' in resolved) {
      return this.refuse(provider, resolved.refused, client, resolved.userId);
    }
    const { user } = resolved;
    const issued = await this.refreshTokens.startFamily(user, client);
    if (!issued) return this.refuse(provider, 'account_changed', client, user.id);
    await this.audit.record({
      event: 'login_success',
      userId: user.id,
      client,
      metadata: { provider },
    });
    return {
      tokens: { accessToken: await this.accessTokens.sign(issued), refreshToken: issued.token },
    };
  }

  async refuse(
    provider: string,
    reason: RefusalReason,
    client: ClientInfo,
    userId?: string,
  ): Promise<OAuthLoginResult> {
    await this.audit.record({
      event: 'login_failure',
      userId,
      client,
      metadata: { reason, provider },
    });
    return { refused: reason };
  }

  /** Refuses to remove the last way to log in. */
  async unlink({ userId }: Session, provider: string, client: ClientInfo): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const user = await tx.user.findUnique({
        where: { id: userId, isActive: true },
        include: { oauthAccounts: true },
      });
      const account = user?.oauthAccounts.find((linked) => linked.provider === provider);
      if (!user || !account) throw new NotFoundException('This provider is not linked');
      // A linked provider without keys cannot be used to log in, so it does not count.
      const hasOther = user.oauthAccounts.some(
        (linked) => linked !== account && this.oauth.enabled.includes(linked.provider),
      );
      if (!user.passwordHash && !hasOther) {
        throw new ConflictException('Set a password first. This is the only way to log in.');
      }
      await tx.oAuthAccount.delete({ where: { id: account.id } });
      await this.audit.record(
        { event: 'oauth_unlinked', userId, client, metadata: { provider } },
        tx,
      );
    });
  }

  private async resolveUser(
    provider: string,
    identity: OAuthIdentity,
    client: ClientInfo,
  ): Promise<Resolved> {
    const attempt = () =>
      this.prisma.$transaction((tx) => this.findOrCreateUser(tx, provider, identity, client));
    try {
      return await attempt();
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      // Another request created the same account first. Now it can be found.
      return attempt();
    }
  }

  private async findOrCreateUser(
    tx: Prisma.TransactionClient,
    provider: string,
    identity: OAuthIdentity,
    client: ClientInfo,
  ): Promise<Resolved> {
    const account = { provider, providerAccountId: identity.id };
    const linked = await tx.oAuthAccount.findUnique({
      where: { provider_providerAccountId: account },
      include: { user: true },
    });
    if (linked) return activeOnly(linked.user);

    // Everything below trusts the address, so it must come before any lookup by email.
    const { data } = emailSchema.safeParse({ email: identity.verifiedEmail });
    if (!data) return { refused: 'email_not_verified' };
    const { email } = data;
    const displayName = toDisplayName(identity.displayName, email);

    const found = await tx.user.findUnique({ where: { email }, select: { id: true } });
    if (!found) {
      const user = await tx.user.create({
        data: {
          email,
          displayName,
          emailVerifiedAt: new Date(),
          oauthAccounts: { create: account },
        },
      });
      await this.recordLink(tx, user.id, provider, client);
      return { user };
    }

    await lockUser(tx, found.id);
    // Read after taking the lock: another request may have changed the account.
    const user = await tx.user.findUniqueOrThrow({
      where: { id: found.id },
      include: { oauthAccounts: { where: { provider } } },
    });
    const [existing] = user.oauthAccounts;
    if (existing && existing.providerAccountId !== identity.id) {
      // For example an address that was given to a new person, who then opened a new account.
      return { refused: 'other_account_linked', userId: user.id };
    }
    if (existing || !user.isActive) return activeOnly(user);

    await tx.oAuthAccount.create({ data: { ...account, userId: user.id } });
    await this.recordLink(tx, user.id, provider, client);
    if (user.emailVerifiedAt) return { user };
    return { user: await this.claimUnverified(tx, user, displayName, client) };
  }

  /**
   * Anyone can register an address they do not own. The provider has now shown who owns it, so
   * nothing that was set or issued before may give access to the account.
   */
  private async claimUnverified(
    tx: Prisma.TransactionClient,
    { id: userId, passwordHash }: User,
    displayName: string,
    client: ClientInfo,
  ): Promise<User> {
    await this.refreshTokens.revokeAll(tx, userId);
    await this.emailTokens.revokeAll(tx, userId, 'VERIFY');
    await this.emailTokens.revokeAll(tx, userId, 'RESET');
    await this.audit.record({ event: 'email_verified', userId, client }, tx);
    if (passwordHash) await this.audit.record({ event: 'password_removed', userId, client }, tx);
    return tx.user.update({
      where: { id: userId },
      data: { passwordHash: null, displayName, emailVerifiedAt: new Date() },
    });
  }

  private recordLink(
    tx: Prisma.TransactionClient,
    userId: string,
    provider: string,
    client: ClientInfo,
  ): Promise<void> {
    return this.audit.record({ event: 'oauth_linked', userId, client, metadata: { provider } }, tx);
  }
}

const activeOnly = (user: User): Resolved =>
  user.isActive ? { user } : { refused: 'inactive', userId: user.id };

function toDisplayName(name: string | null, email: string): string {
  const usable = name?.trim() || email.slice(0, email.indexOf('@'));
  return usable.slice(0, DISPLAY_NAME_MAX);
}
