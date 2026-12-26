import {
  Controller,
  Delete,
  Get,
  HttpStatus,
  Inject,
  Logger,
  NotFoundException,
  Param,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiFoundResponse,
  ApiNotFoundResponse,
  ApiOperation,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Client, type ClientInfo } from '../../common/client-info.js';
import { errorCode } from '../../common/error-code.js';
import { validated } from '../../common/zod-validation.pipe.js';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { Answer } from '../../docs/answer.decorator.js';
import type { Session } from '../access-token.service.js';
import { AuthCookies } from '../auth-cookies.js';
import { CREDENTIALS_LIMIT, CurrentSession, Public } from '../auth.decorators.js';
import { OAuthClient } from './oauth-client.js';
import {
  type CallbackQuery,
  callbackQuerySchema,
  providerSchema,
  startQuerySchema,
} from './oauth.dto.js';
import { type OAuthLoginResult, OAuthService, type RefusalReason } from './oauth.service.js';

const Provider = () => Param('provider', validated(providerSchema));

/** What the login page is told. The exact reason of any other refusal is only in the audit log. */
const PUBLIC_ERRORS: Partial<Record<RefusalReason, string>> = {
  cancelled: 'oauth_cancelled',
  // Decided before any account is looked up, so it does not tell whether one exists.
  email_not_verified: 'oauth_email_not_verified',
};

/** Must stay the last controller under `auth`, because `:provider` matches any name. */
@Controller('auth/:provider')
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly client: OAuthClient,
    private readonly oauth: OAuthService,
    private readonly cookies: AuthCookies,
  ) {}

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Get()
  @ApiOperation({
    summary: 'Log in with a provider',
    description: 'Open the address in the browser. A script cannot follow the redirect.',
  })
  @ApiFoundResponse({ description: 'Redirects to the provider' })
  @ApiNotFoundResponse({ description: 'The provider is not turned on' })
  async start(
    @Provider() provider: string,
    @Query(validated(startQuerySchema)) _query: object,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.requireEnabled(provider);
    await this.client.redirectToProvider(provider, request, response);
  }

  /** The browser arrives here from the provider, so every outcome is a redirect to the web app. */
  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Get('callback')
  @ApiOperation({ summary: 'Where the provider sends the browser back to' })
  @ApiFoundResponse({
    description: 'Redirects to the web app. Sets the session cookies on success',
  })
  @ApiNotFoundResponse({ description: 'The provider is not turned on' })
  async callback(
    @Provider() provider: string,
    @Query(validated(callbackQuerySchema)) query: CallbackQuery,
    @Client() client: ClientInfo,
    @Req() request: Request,
    @Res() response: Response,
  ): Promise<void> {
    this.requireEnabled(provider);
    const result = await this.finish(provider, query, client, request, response);
    if ('tokens' in result) {
      this.cookies.set(response, result.tokens);
      response.redirect(`${this.config.WEB_ORIGIN}/`);
    } else {
      const error = PUBLIC_ERRORS[result.refused] ?? 'oauth_failed';
      response.redirect(`${this.config.WEB_ORIGIN}/login?error=${error}`);
    }
  }

  @Delete()
  @ApiOperation({ summary: 'Unlink a login provider from the logged-in user' })
  @Answer(HttpStatus.NO_CONTENT, 'The provider is unlinked')
  @ApiNotFoundResponse({ description: 'The provider is not linked' })
  @ApiConflictResponse({ description: 'It is the only way to log in' })
  unlink(
    @Provider() provider: string,
    @CurrentSession() session: Session,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.oauth.unlink(session, provider, client);
  }

  private async finish(
    provider: string,
    { error }: CallbackQuery,
    client: ClientInfo,
    request: Request,
    response: Response,
  ): Promise<OAuthLoginResult> {
    this.client.endFlow(provider, response);
    if (error) {
      const reason = error === 'access_denied' ? 'cancelled' : 'provider_error';
      return this.oauth.refuse(provider, reason, client);
    }
    let identity;
    try {
      identity = await this.client.identify(provider, request, response);
    } catch (failure) {
      // Only the code: the message can contain what the provider sent, including tokens.
      this.logger.error(`Login with ${provider} failed (${errorCode(failure)})`);
      return this.oauth.refuse(provider, 'provider_error', client);
    }
    if (!identity) return this.oauth.refuse(provider, 'invalid_state', client);
    return this.oauth.login(provider, identity, client);
  }

  private requireEnabled(provider: string): void {
    if (!this.client.enabled.includes(provider)) throw new NotFoundException();
  }
}
