import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { ClientInfo } from '../common/client-info.js';
import { lockUser } from '../prisma/lock-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import { AccessTokenService, type Session } from './access-token.service.js';
import { AccountMailService } from './account-mail.service.js';
import type { ChangePasswordDto, ResetPasswordDto } from './auth.dto.js';
import type { SessionTokens } from './auth.service.js';
import { EmailTokenService } from './email-token.service.js';
import { PasswordService } from './password.service.js';
import { RefreshTokenService } from './refresh-token.service.js';

const invalidLink = () => new BadRequestException('This link is invalid or has expired');
const wrongPassword = () => new BadRequestException('The current password is wrong');

/** Email verification and password changes. */
@Injectable()
export class AccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly emailTokens: EmailTokenService,
    private readonly mails: AccountMailService,
    private readonly audit: AuditService,
  ) {}

  async verifyEmail(token: string, client: ClientInfo): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const userId = await this.emailTokens.consume(tx, token, 'VERIFY');
      if (!userId) throw invalidLink();
      const { count } = await tx.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      if (count > 0) await this.audit.record({ event: 'email_verified', userId, client }, tx);
    });
  }

  /** Also verifies the email, because the link proves that the user can read mail sent to it. */
  async resetPassword({ token, password }: ResetPasswordDto, client: ClientInfo): Promise<void> {
    // Checked before hashing, so that made-up tokens cost little.
    if (!(await this.emailTokens.isUsable(token, 'RESET'))) throw invalidLink();
    const passwordHash = await this.passwords.hash(password);

    const user = await this.prisma.$transaction(async (tx) => {
      const userId = await this.emailTokens.consume(tx, token, 'RESET');
      if (!userId) throw invalidLink();
      const { count } = await tx.user.updateMany({
        where: { id: userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      if (count > 0) await this.audit.record({ event: 'email_verified', userId, client }, tx);
      await this.emailTokens.revokeAll(tx, userId, 'RESET');
      await this.refreshTokens.revokeAll(tx, userId);
      await this.audit.record({ event: 'password_reset', userId, client }, tx);
      return tx.user.update({ where: { id: userId }, data: { passwordHash } });
    });
    this.mails.passwordChanged(user);
  }

  /** Ends all other sessions and returns new tokens for this one. */
  async changePassword(
    session: Session,
    { currentPassword, newPassword }: ChangePasswordDto,
    client: ClientInfo,
  ): Promise<SessionTokens> {
    const { userId } = session;
    const user = await this.users.findActiveById(userId);
    if (!user) throw new UnauthorizedException();
    if (!(await this.passwords.verify(user.passwordHash, currentPassword))) {
      await this.audit.record({ event: 'password_change_failure', userId, client });
      throw wrongPassword();
    }
    const passwordHash = await this.passwords.hash(newPassword);

    const issued = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      // The access token can outlive its session. It must not bring a revoked session back.
      const next = await this.refreshTokens.rotateSession(tx, session, client);
      if (!next) throw new UnauthorizedException();
      // Matches only while the password that was checked above is still the current one.
      const { count } = await tx.user.updateMany({
        where: { id: userId, passwordHash: user.passwordHash, isActive: true },
        data: { passwordHash },
      });
      if (count === 0) throw wrongPassword();
      await this.emailTokens.revokeAll(tx, userId, 'RESET');
      await this.refreshTokens.revokeAll(tx, userId, session.familyId);
      await this.audit.record({ event: 'password_change', userId, client }, tx);
      return next;
    });
    this.mails.passwordChanged(user);
    return { accessToken: await this.accessTokens.sign(issued), refreshToken: issued.token };
  }
}
