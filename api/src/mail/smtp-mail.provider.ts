import { Inject, Injectable } from '@nestjs/common';
import { createTransport, type SMTPTransportOptions } from 'nodemailer';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import type { MailMessage, MailProvider } from './mail-provider.js';

const IMPLICIT_TLS_PORT = 465;

export function smtpOptions(config: AppConfig): SMTPTransportOptions {
  const secure = config.SMTP_PORT === IMPLICIT_TLS_PORT;
  return {
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure,
    // Mails carry login links, so production refuses to send them over a plain connection.
    requireTLS: config.NODE_ENV === 'production' && !secure,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASS } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}

@Injectable()
export class SmtpMailProvider implements MailProvider {
  private readonly transport: ReturnType<typeof createTransport>;
  private readonly from: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    this.transport = createTransport(smtpOptions(config));
    this.from = config.MAIL_FROM;
  }

  async send({ to, subject, text, html, images }: MailMessage): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      // As an object, so that the address is never parsed as a list of recipients.
      to: { name: '', address: to },
      subject,
      text,
      html,
      attachments: images,
    });
  }
}
