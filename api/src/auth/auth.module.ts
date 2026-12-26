import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { BackgroundTasks } from '../common/background-tasks.js';
import { MailModule } from '../mail/mail.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UsersModule } from '../users/users.module.js';
import { AccessTokenService } from './access-token.service.js';
import { AccountMailService } from './account-mail.service.js';
import { AccountController } from './account.controller.js';
import { AccountService } from './account.service.js';
import { AuthCookies } from './auth-cookies.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { EmailTokenService } from './email-token.service.js';
import { OAuthClient } from './oauth/oauth-client.js';
import { OAUTH_PROVIDERS } from './oauth/oauth-provider.js';
import { oauthProviders } from './oauth/oauth-providers.js';
import { OAuthController } from './oauth/oauth.controller.js';
import { OAuthService } from './oauth/oauth.service.js';
import { PasswordService } from './password.service.js';
import { SessionsModule } from './sessions.module.js';

@Module({
  imports: [AuditModule, MailModule, RolesModule, SessionsModule, UsersModule],
  controllers: [AuthController, AccountController, OAuthController],
  providers: [
    AuthService,
    AccountService,
    AccountMailService,
    AuthCookies,
    AccessTokenService,
    BackgroundTasks,
    EmailTokenService,
    OAuthClient,
    OAuthService,
    PasswordService,
    { provide: OAUTH_PROVIDERS, useValue: oauthProviders },
  ],
  exports: [AccessTokenService, SessionsModule],
})
export class AuthModule {}
