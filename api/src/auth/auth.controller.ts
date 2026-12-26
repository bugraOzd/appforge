import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiOperation, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Client, type ClientInfo } from '../common/client-info.js';
import { validated } from '../common/zod-validation.pipe.js';
import { Answer } from '../docs/answer.decorator.js';
import type { Session } from './access-token.service.js';
import { ACCESS_COOKIE, AuthCookies, readCookie, REFRESH_COOKIE } from './auth-cookies.js';
import { CREDENTIALS_LIMIT, CurrentSession, Public } from './auth.decorators.js';
import {
  type LoginDto,
  loginSchema,
  type MeResponse,
  meResponseSchema,
  type MessageResponse,
  messageResponseSchema,
  type ProvidersResponse,
  providersResponseSchema,
  type RegisterDto,
  registerSchema,
  type UserResponse,
  userResponseSchema,
} from './auth.dto.js';
import { AuthService } from './auth.service.js';
import { OAuthClient } from './oauth/oauth-client.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookies,
    private readonly oauth: OAuthClient,
  ) {}

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('register')
  @ApiOperation({ summary: 'Create an account and send a verification mail' })
  @Answer(
    HttpStatus.ACCEPTED,
    'The same answer whether or not the address is taken',
    messageResponseSchema,
  )
  async register(@Body(validated(registerSchema)) body: RegisterDto): Promise<MessageResponse> {
    await this.auth.register(body);
    return { message: 'Registration received. Check your email for the next step.' };
  }

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('login')
  @ApiOperation({ summary: 'Log in with email and password' })
  @Answer(HttpStatus.OK, 'Sets the session cookies', userResponseSchema)
  @ApiUnauthorizedResponse({ description: 'Wrong email or password, or the email is not verified' })
  async login(
    @Body(validated(loginSchema)) body: LoginDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<UserResponse> {
    const { user, tokens } = await this.auth.login(body, client);
    this.cookies.set(response, tokens);
    return user;
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Replace the session cookies. Needs the refresh cookie' })
  @Answer(HttpStatus.NO_CONTENT, 'Sets new session cookies')
  @ApiUnauthorizedResponse({ description: 'The refresh token is missing, expired or already used' })
  async refresh(
    @Req() request: Request,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readCookie(request, REFRESH_COOKIE);
    const tokens = token && (await this.auth.refresh(token, client));
    if (!tokens) {
      this.cookies.clear(response);
      throw new UnauthorizedException();
    }
    this.cookies.set(response, tokens);
  }

  /** Public, because logging out must also work after the access token has expired. */
  @Public()
  @Post('logout')
  @ApiOperation({ summary: 'Log out, also with an expired access token' })
  @Answer(HttpStatus.NO_CONTENT, 'Clears the session cookies')
  async logout(
    @Req() request: Request,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    // Clear first, so the cookies are gone even if revoking the family fails.
    this.cookies.clear(response);
    const token = readCookie(request, ACCESS_COOKIE);
    if (token) await this.auth.logout(token, client);
  }

  @Get('me')
  @ApiOperation({ summary: 'Show the logged-in user' })
  @Answer(HttpStatus.OK, 'The logged-in user', meResponseSchema)
  me(@CurrentSession() session: Session): Promise<MeResponse> {
    return this.auth.me(session);
  }

  /** Lets the login page show only the buttons that work. */
  @Public()
  @Get('providers')
  @ApiOperation({ summary: 'List the login providers that are turned on' })
  @Answer(HttpStatus.OK, 'The names of the providers', providersResponseSchema)
  providers(): ProvidersResponse {
    return { providers: this.oauth.enabled };
  }
}
