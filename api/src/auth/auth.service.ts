import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { ClientInfo } from '../common/client-info.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import type { User } from '../generated/prisma/client.js';
import { AccessService } from '../roles/access.service.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService, type Session } from './access-token.service.js';
import { AccountMailService } from './account-mail.service.js';
import type { LoginDto, MeResponse, RegisterDto, UserResponse } from './auth.dto.js';
import { PasswordService } from './password.service.js';
import { type IssuedToken, RefreshTokenService } from './refresh-token.service.js';

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly mails: AccountMailService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Does the same work for a new and a taken email. Only the owner of the address learns which
   * one it was, by mail.
   */
  async register({ email, password, displayName }: RegisterDto): Promise<void> {
    const passwordHash = await this.passwords.hash(password);
    const created = await this.users.createIfEmailIsFree({ email, displayName, passwordHash });
    this.mails.registered(email, created);
  }

  async login(
    { email, password }: LoginDto,
    client: ClientInfo,
  ): Promise<{ user: UserResponse; tokens: SessionTokens }> {
    const user = await this.users.findByEmail(email);
    const passwordMatches = await this.passwords.verify(user?.passwordHash, password);

    if (!user) return this.refuseLogin('unknown_email', client);
    if (!passwordMatches) return this.refuseLogin('wrong_password', client, user.id);
    if (!user.isActive) return this.refuseLogin('inactive', client, user.id);
    if (this.config.REQUIRE_EMAIL_VERIFICATION && !user.emailVerifiedAt) {
      // The answer must not mention verification: that would show that the account exists.
      this.mails.verification(user.email);
      return this.refuseLogin('email_not_verified', client, user.id);
    }

    const issued = await this.refreshTokens.startFamily(user, client);
    if (!issued) return this.refuseLogin('account_changed', client, user.id);
    await this.audit.record({ event: 'login_success', userId: user.id, client });
    return { user: toUserResponse(user), tokens: await this.toTokens(issued) };
  }

  /** Returns null when the refresh token is not usable. */
  async refresh(refreshToken: string, client: ClientInfo): Promise<SessionTokens | null> {
    const issued = await this.refreshTokens.rotate(refreshToken, client);
    return issued && this.toTokens(issued);
  }

  /** Works with an expired access token too, as long as its signature is valid. */
  async logout(accessToken: string, client: ClientInfo): Promise<void> {
    const session = await this.accessTokens.verifyIgnoringExpiry(accessToken);
    if (session) await this.refreshTokens.endSession(session, client);
  }

  async me({ userId }: Session): Promise<MeResponse> {
    const user = await this.users.findActiveWithProviders(userId);
    const access = user && (await this.access.load(userId));
    if (!access) throw new UnauthorizedException();
    return {
      ...toUserResponse(user),
      hasPassword: user.passwordHash !== null,
      linkedProviders: user.oauthAccounts.map(({ provider }) => provider),
      permissions: [...access.permissions].sort(),
    };
  }

  /** The reason goes into the audit log only. The client always gets the same answer. */
  private async refuseLogin(reason: string, client: ClientInfo, userId?: string): Promise<never> {
    await this.audit.record({ event: 'login_failure', userId, client, metadata: { reason } });
    throw new UnauthorizedException('Invalid email or password');
  }

  private async toTokens({ token, ...session }: IssuedToken): Promise<SessionTokens> {
    return { accessToken: await this.accessTokens.sign(session), refreshToken: token };
  }
}

function toUserResponse(user: User): UserResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerifiedAt !== null,
  };
}
