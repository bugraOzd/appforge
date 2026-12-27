import { describe, expect, it } from 'vitest';
import { parseConfig } from '../config/config.js';
import { smtpOptions } from './smtp-mail.provider.js';

const options = (env: Record<string, string>) =>
  smtpOptions(
    parseConfig({
      NODE_ENV: 'production',
      WEB_ORIGIN: 'https://app.test',
      DATABASE_URL: 'postgresql://app:value@db.internal:5432/app',
      JWT_ACCESS_SECRET: '0123456789abcdef'.repeat(3),
      SMTP_HOST: 'smtp.internal',
      SMTP_PORT: '587',
      MAIL_FROM: 'no-reply@app.test',
      ...env,
    }),
  );

describe('smtpOptions', () => {
  it('always uses TLS in production', () => {
    expect(options({})).toMatchObject({ secure: false, requireTLS: true });
    expect(options({ SMTP_PORT: '465' })).toMatchObject({ secure: true });
  });

  it('allows a local mail catcher without TLS in development', () => {
    expect(options({ NODE_ENV: 'development' })).toMatchObject({ requireTLS: false });
  });

  it('logs in only when a user is configured', () => {
    expect(options({}).auth).toBeUndefined();
    expect(options({ SMTP_USER: 'app', SMTP_PASS: 'value' }).auth).toEqual({
      user: 'app',
      pass: 'value',
    });
  });
});
