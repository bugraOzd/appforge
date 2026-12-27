import { Module } from '@nestjs/common';
import { MAIL_PROVIDER } from './mail-provider.js';
import { SmtpMailProvider } from './smtp-mail.provider.js';

@Module({
  providers: [{ provide: MAIL_PROVIDER, useClass: SmtpMailProvider }],
  exports: [MAIL_PROVIDER],
})
export class MailModule {}
