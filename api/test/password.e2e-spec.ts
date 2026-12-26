import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BackgroundTasks } from '../src/common/background-tasks.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createApp, WEB_ORIGIN } from './support/app.js';
import { ApiClient, newEmail, PASSWORD, setCookies, tokensOf } from './support/client.js';
import { LogCollector } from './support/logs.js';
import { mailsTo, tokenIn } from './support/mailpit.js';

const NEW_PASSWORD = 'an even longer password';
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('passwords', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp();
    api = new ApiClient(app);
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  const forgot = (email: string) => api.post('forgot-password', { email });
  const reset = (token: string, password = NEW_PASSWORD) =>
    api.post('reset-password', { token, password });
  const lastMail = async (email: string) => (await mailsTo(app, email)).at(-1);
  const requestReset = async (email: string) => {
    // A registration mail that is still being sent could otherwise arrive after the reset mail.
    await app.get(BackgroundTasks).drain();
    await forgot(email).expect(202);
    return tokenIn(await lastMail(email), 'reset-password');
  };
  const passCooldown = (email: string) =>
    prisma.emailToken.updateMany({
      where: { user: { email } },
      data: { createdAt: new Date(Date.now() - 61_000) },
    });
  const auditEvents = async (email: string) =>
    (
      await prisma.auditLog.findMany({ where: { user: { email } }, orderBy: { createdAt: 'asc' } })
    ).map(({ event }) => event);

  describe('forgot', () => {
    it('answers the same for known, inactive and unknown addresses', async () => {
      const known = await api.createVerifiedUser();
      const inactive = await api.createVerifiedUser();
      await prisma.user.update({ where: { email: inactive }, data: { isActive: false } });
      const unknown = newEmail();

      const responses = [];
      for (const email of [known, inactive, unknown]) {
        responses.push(await forgot(email).expect(202));
      }
      for (const { body } of responses) expect(body).toEqual(responses[0]?.body);
      expect((await lastMail(known))?.Subject).toBe('Reset your password');
      expect(await mailsTo(app, inactive)).toHaveLength(1);
      expect(await mailsTo(app, unknown)).toHaveLength(0);
    });

    it('sends nothing within 60 seconds and keeps the last link valid', async () => {
      const email = await api.createVerifiedUser();
      const token = await requestReset(email);
      await forgot(email).expect(202);
      expect(await mailsTo(app, email)).toHaveLength(2);
      await reset(token).expect(204);
    });

    it('stores only the hash of the token, valid for 30 minutes', async () => {
      const email = await api.createVerifiedUser();
      const token = await requestReset(email);
      const row = await prisma.emailToken.findFirstOrThrow({
        where: { user: { email }, type: 'RESET' },
      });
      expect(row.tokenHash).toBe(sha256(token));
      expect(Number(row.expiresAt) - Number(row.createdAt)).toBe(30 * 60 * 1000);
    });
  });

  describe('reset', () => {
    it('sets the password, ends all sessions and tells the user', async () => {
      const { email, ...first } = await api.signUp();
      const second = tokensOf(await api.login(email).expect(200));
      await reset(await requestReset(email)).expect(204);

      await api.refresh(first.refresh).expect(401);
      await api.refresh(second.refresh).expect(401);
      await api.login(email).expect(401);
      await api.login(email, NEW_PASSWORD).expect(200);
      expect((await lastMail(email))?.Subject).toBe('Your password was changed');
      expect(await auditEvents(email)).toContain('password_reset');
    });

    it('verifies the email, because the link proves ownership', async () => {
      const email = newEmail();
      await api.register(email).expect(202);
      await reset(await requestReset(email)).expect(204);
      await api.login(email, NEW_PASSWORD).expect(200);
      expect(await auditEvents(email)).toEqual([
        'email_verified',
        'password_reset',
        'login_success',
      ]);
    });

    it('applies the password policy without using up the token', async () => {
      const email = await api.createVerifiedUser();
      const token = await requestReset(email);
      await reset(token, 'short').expect(400);
      await reset(token, 'password123').expect(400);
      await reset(token).expect(204);
    });

    it('refuses a used, replaced, expired, unknown or wrong-type token', async () => {
      const email = newEmail();
      await api.register(email).expect(202);
      const wrongType = tokenIn(await lastMail(email), 'verify-email');
      const replaced = await requestReset(email);
      await passCooldown(email);
      const used = await requestReset(email);
      await reset(used).expect(204);
      await passCooldown(email);
      const expired = await requestReset(email);
      await prisma.emailToken.updateMany({
        where: { tokenHash: sha256(expired) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      for (const token of [wrongType, replaced, used, expired, 'x'.repeat(43)]) {
        const response = await reset(token, 'yet another password').expect(400);
        expect(response.body).toMatchObject({ message: 'This link is invalid or has expired' });
      }
      await api.login(email, NEW_PASSWORD).expect(200);
    });

    it('accepts a token once when it is used twice at the same time', async () => {
      for (let round = 0; round < 5; round++) {
        const token = await requestReset(await api.createVerifiedUser());
        const responses = await Promise.all([reset(token), reset(token)]);
        expect(responses.map(({ status }) => status).sort()).toEqual([204, 400]);
      }
    });

    it('leaves no session when a refresh or login runs at the same time', async () => {
      for (let round = 0; round < 5; round++) {
        const { email, refresh } = await api.signUp();
        const token = await requestReset(email);
        await Promise.all([reset(token).expect(204), api.refresh(refresh), api.login(email)]);
        expect(
          await prisma.refreshToken.count({ where: { user: { email }, revokedAt: null } }),
        ).toBe(0);
      }
    });
  });

  describe('change', () => {
    it('keeps this session, with new tokens, and ends the others', async () => {
      const { email, ...current } = await api.signUp();
      const other = tokensOf(await api.login(email).expect(200));
      const response = await api.changePassword(current.access, PASSWORD, NEW_PASSWORD).expect(204);
      const rotated = tokensOf(response);

      await api.me(rotated.access).expect(200);
      await api.refresh(rotated.refresh).expect(204);
      await api.refresh(other.refresh).expect(401);
      await api.login(email).expect(401);
      await api.login(email, NEW_PASSWORD).expect(200);
      expect((await lastMail(email))?.Subject).toBe('Your password was changed');
      expect(await auditEvents(email)).toContain('password_change');
    });

    it('treats the replaced refresh token as reuse', async () => {
      const { access, refresh } = await api.signUp();
      const rotated = tokensOf(await api.changePassword(access, PASSWORD, NEW_PASSWORD));
      await api.refresh(refresh).expect(401);
      await api.refresh(rotated.refresh).expect(401);
    });

    it('invalidates an open reset link', async () => {
      const { email, access } = await api.signUp();
      const token = await requestReset(email);
      await api.changePassword(access, PASSWORD, NEW_PASSWORD).expect(204);
      await reset(token, 'yet another password').expect(400);
    });

    it('refuses a wrong current password and changes nothing', async () => {
      const { email, access, refresh } = await api.signUp();
      const response = await api.changePassword(access, 'wrong password', NEW_PASSWORD).expect(400);
      expect(setCookies(response)).toEqual({});
      expect(await auditEvents(email)).toEqual(['login_success', 'password_change_failure']);
      await api.refresh(refresh).expect(204);
      await api.login(email).expect(200);
    });

    it('applies the password policy', async () => {
      const { access } = await api.signUp();
      await api.changePassword(access, PASSWORD, 'password123').expect(400);
    });

    it('needs a session that was not logged out', async () => {
      const { email, access } = await api.signUp();
      await api.changePassword('', PASSWORD, NEW_PASSWORD).expect(401);
      await api.logout(access).expect(204);
      await api.changePassword(access, PASSWORD, NEW_PASSWORD).expect(401);
      await api.login(email).expect(200);
    });
  });

  it('escapes the display name in HTML mail', async () => {
    const displayName = '<img src=x onerror="alert(1)"> & Co';
    const email = newEmail();
    await api.post('register', { email, password: PASSWORD, displayName }).expect(202);
    await reset(await requestReset(email)).expect(204);
    const mail = await lastMail(email);
    expect(mail?.HTML).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; Co');
    expect(mail?.HTML).not.toContain('<img src=x');
    expect(mail?.Text).toContain(displayName);
  });
});

describe('mail failures and logs', () => {
  const runFlow = async (app: INestApplication<Server>) => {
    const api = new ApiClient(app);
    const logs = new LogCollector();
    app.useLogger(logs);
    const { email, access } = await api.signUp();
    await api.post('forgot-password', { email }).expect(202);
    await api.changePassword(access, PASSWORD, NEW_PASSWORD).expect(204);
    await api.login(email, 'wrong password').expect(401);
    const mails = await mailsTo(app, email);
    await app.close();
    return { mails, output: logs.lines.join('\n') };
  };

  const expectNothingPrivate = (output: string) => {
    for (const secret of ['@example.com', 'token', WEB_ORIGIN, PASSWORD, NEW_PASSWORD]) {
      expect(output).not.toContain(secret);
    }
  };

  it('logs nothing private when mails are sent', async () => {
    const { mails, output } = await runFlow(await createApp());
    expect(mails).toHaveLength(3);
    expectNothingPrivate(output);
  });

  it('answers as usual when the mail server is down, and logs only the error code', async () => {
    const { mails, output } = await runFlow(await createApp({ env: { SMTP_PORT: '1' } }));
    expect(mails).toHaveLength(0);
    expect(output).toMatch(/Task "password reset mail" failed \(E\w+\)/);
    expectNothingPrivate(output);
  });

  it('does not send over an unencrypted connection in production', async () => {
    const { mails, output } = await runFlow(await createApp({ env: { NODE_ENV: 'production' } }));
    expect(mails).toHaveLength(0);
    expect(output).toMatch(/Task "password reset mail" failed \(E\w+\)/);
  });
});
