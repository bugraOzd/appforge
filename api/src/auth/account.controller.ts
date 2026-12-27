import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiBadRequestResponse, ApiOperation } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Client, type ClientInfo } from '../common/client-info.js';
import { validated } from '../common/zod-validation.pipe.js';
import { Answer } from '../docs/answer.decorator.js';
import type { Session } from './access-token.service.js';
import { AccountMailService } from './account-mail.service.js';
import { AccountService } from './account.service.js';
import { AuthCookies } from './auth-cookies.js';
import { CREDENTIALS_LIMIT, CurrentSession, Public } from './auth.decorators.js';
import {
  type ChangePasswordDto,
  changePasswordSchema,
  type EmailDto,
  emailSchema,
  type MessageResponse,
  messageResponseSchema,
  type ResetPasswordDto,
  resetPasswordSchema,
  type VerifyEmailDto,
  verifyEmailSchema,
} from './auth.dto.js';

@Controller('auth')
export class AccountController {
  constructor(
    private readonly account: AccountService,
    private readonly mails: AccountMailService,
    private readonly cookies: AuthCookies,
  ) {}

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('verify-email')
  @ApiOperation({ summary: 'Verify an email address with the token from the mail' })
  @Answer(HttpStatus.NO_CONTENT, 'The address is verified')
  @ApiBadRequestResponse({ description: 'The request is not valid, or the token does not work' })
  verifyEmail(
    @Body(validated(verifyEmailSchema)) { token }: VerifyEmailDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.account.verifyEmail(token, client);
  }

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('resend-verification')
  @ApiOperation({ summary: 'Ask for a new verification mail' })
  @Answer(HttpStatus.ACCEPTED, 'Always the same answer', messageResponseSchema)
  resendVerification(@Body(validated(emailSchema)) { email }: EmailDto): MessageResponse {
    this.mails.verification(email);
    return { message: 'If this address has an unverified account, a mail is on its way.' };
  }

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('forgot-password')
  @ApiOperation({ summary: 'Ask for a password reset mail' })
  @Answer(HttpStatus.ACCEPTED, 'Always the same answer', messageResponseSchema)
  forgotPassword(@Body(validated(emailSchema)) { email }: EmailDto): MessageResponse {
    this.mails.passwordReset(email);
    return { message: 'If this address has an account, a mail is on its way.' };
  }

  @Public()
  @Throttle(CREDENTIALS_LIMIT)
  @Post('reset-password')
  @ApiOperation({ summary: 'Set a new password with the token from the mail' })
  @Answer(HttpStatus.NO_CONTENT, 'The password is changed and all sessions are ended')
  @ApiBadRequestResponse({ description: 'The request is not valid, or the token does not work' })
  resetPassword(
    @Body(validated(resetPasswordSchema)) body: ResetPasswordDto,
    @Client() client: ClientInfo,
  ): Promise<void> {
    return this.account.resetPassword(body, client);
  }

  @Throttle(CREDENTIALS_LIMIT)
  @Post('change-password')
  @ApiOperation({ summary: 'Change the password of the logged-in user' })
  @Answer(HttpStatus.NO_CONTENT, 'Ends all other sessions and sets new session cookies')
  @ApiBadRequestResponse({
    description: 'The request is not valid, or the current password is wrong',
  })
  async changePassword(
    @CurrentSession() session: Session,
    @Body(validated(changePasswordSchema)) body: ChangePasswordDto,
    @Client() client: ClientInfo,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    this.cookies.set(response, await this.account.changePassword(session, body, client));
  }
}
