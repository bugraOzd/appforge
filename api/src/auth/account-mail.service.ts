import { Inject, Injectable } from '@nestjs/common';
import { BackgroundTasks } from '../common/background-tasks.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import type { User } from '../generated/prisma/client.js';
import { MAIL_PROVIDER, type MailProvider } from '../mail/mail-provider.js';
import { type MailContent, renderMail } from '../mail/render-mail.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService } from '../users/users.service.js';
import {
  accountExistsMail,
  passwordChangedMail,
  registeredAgainMail,
  resetPasswordMail,
  verifyEmailMail,
} from './account-mails.js';
import { EmailTokenService, MAIL_COOLDOWN_MS } from './email-token.service.js';

/**
 * Decides which mail an account gets and sends it. Every method returns at once and does all of
 * its work in the background, including the lookup, so that neither the response nor its timing
 * tells whether the account exists.
 */
@Injectable()
export class AccountMailService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(MAIL_PROVIDER) private readonly mail: MailProvider,
    private readonly tasks: BackgroundTasks,
    private readonly users: UsersService,
    private readonly emailTokens: EmailTokenService,
    private readonly prisma: PrismaService,
  ) {}

  /** `created` is false when the address already had an account. */
  registered(email: string, created: boolean): void {
    this.forActiveUser('registration mail', email, async (user) => {
      if (user.emailVerifiedAt) await this.sendAccountExists(user);
      else await this.sendVerification(user, !created);
    });
  }

  /** Does nothing for an unknown, inactive or already verified address. */
  verification(email: string): void {
    this.forActiveUser('verification mail', email, async (user) => {
      if (!user.emailVerifiedAt) await this.sendVerification(user, false);
    });
  }

  passwordReset(email: string): void {
    this.forActiveUser('password reset mail', email, async (user) => {
      const token = await this.emailTokens.issue(user.id, 'RESET');
      if (token) await this.send(user, resetPasswordMail(this.link('reset-password', token)));
    });
  }

  passwordChanged(user: Pick<User, 'email' | 'displayName'>): void {
    this.tasks.run('password change mail', () =>
      this.send(user, passwordChangedMail(user.displayName, this.resetPage)),
    );
  }

  private forActiveUser(name: string, email: string, act: (user: User) => Promise<void>): void {
    this.tasks.run(name, async () => {
      const user = await this.users.findByEmail(email);
      if (user?.isActive) await act(user);
    });
  }

  private async sendVerification(user: User, registeredAgain: boolean): Promise<void> {
    const token = await this.emailTokens.issue(user.id, 'VERIFY');
    if (!token) return;
    const url = this.link('verify-email', token);
    await this.send(
      user,
      registeredAgain ? registeredAgainMail(url, this.resetPage) : verifyEmailMail(url),
    );
  }

  private async sendAccountExists(user: User): Promise<void> {
    const now = Date.now();
    // Claims the right to send, so that simultaneous registrations cause one mail.
    const { count } = await this.prisma.user.updateMany({
      where: {
        id: user.id,
        OR: [
          { accountExistsMailedAt: null },
          { accountExistsMailedAt: { lte: new Date(now - MAIL_COOLDOWN_MS) } },
        ],
      },
      data: { accountExistsMailedAt: new Date(now) },
    });
    if (count > 0) await this.send(user, accountExistsMail(user.displayName, this.resetPage));
  }

  private async send({ email }: Pick<User, 'email'>, content: MailContent): Promise<void> {
    await this.mail.send(renderMail(email, content));
  }

  /** The token is in the fragment, which browsers do not send to servers or in Referer headers. */
  private link(page: string, token: string): string {
    return `${this.config.WEB_ORIGIN}/${page}#token=${token}`;
  }

  private get resetPage(): string {
    return `${this.config.WEB_ORIGIN}/forgot-password`;
  }
}
