import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BackgroundTasks } from '../src/common/background-tasks.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createApp, WEB_ORIGIN } from './support/app.js';
import { ApiClient, newEmail, PASSWORD, setCookies } from './support/client.js';
import { mailsTo, tokenIn } from './support/mailpit.js';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('email verification', () => {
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

  const verify = (token: string) => api.post('verify-email', { token });
  const resend = (email: string) => api.post('resend-verification', { email });
  const lastMail = async (email: string) => (await mailsTo(app, email)).at(-1);
  const isVerified = async (email: string) =>
    (await prisma.user.findUniqueOrThrow({ where: { email } })).emailVerifiedAt !== null;
  /** Moves the last mail to the past, so that the next one is allowed. */
  const passCooldown = async (email: string) => {
    await app.get(BackgroundTasks).drain();
    const user = { email };
    const past = new Date(Date.now() - 61_000);
    await prisma.emailToken.updateMany({ where: { user }, data: { createdAt: past } });
    await prisma.user.updateMany({
      where: { email, accountExistsMailedAt: { not: null } },
      data: { accountExistsMailedAt: past },
    });
  };
  const register = async () => {
    const email = newEmail();
    await api.register(email).expect(202);
    return { email, token: tokenIn(await lastMail(email), 'verify-email') };
  };

  it('lets a user register, verify and log in', async () => {
    const { email, token } = await register();
    await api.login(email).expect(401);
    await verify(token).expect(204);
    expect(await isVerified(email)).toBe(true);
    await api.login(email).expect(200);
  });

  it('puts the token in the fragment of a link to the web app, in text and HTML', async () => {
    const { email, token } = await register();
    const mail = await lastMail(email);
    const url = `${WEB_ORIGIN}/verify-email#token=${token}`;
    expect(mail?.Text).toContain(url);
    expect(mail?.HTML).toContain(`href="${url}"`);
  });

  it('stores only the hash of the token, valid for 24 hours', async () => {
    const { email, token } = await register();
    const rows = await prisma.emailToken.findMany({ where: { user: { email } } });
    expect(rows).toHaveLength(1);
    const [row] = rows;
    expect(row?.tokenHash).toBe(sha256(token));
    expect(JSON.stringify(rows)).not.toContain(token);
    expect(Number(row?.expiresAt) - Number(row?.createdAt)).toBe(24 * 60 * 60 * 1000);
  });

  it('writes one audit row without the address or the token', async () => {
    const { email, token } = await register();
    await verify(token).expect(204);
    const rows = await prisma.auditLog.findMany({ where: { user: { email } } });
    expect(rows).toMatchObject([{ event: 'email_verified', metadata: null }]);
    expect(JSON.stringify(rows)).not.toContain(email);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  describe('token', () => {
    it('works once', async () => {
      const { token } = await register();
      await verify(token).expect(204);
      await verify(token).expect(400);
    });

    it('works once when it is used twice at the same time', async () => {
      for (let round = 0; round < 5; round++) {
        const { token } = await register();
        const responses = await Promise.all([verify(token), verify(token)]);
        expect(responses.map(({ status }) => status).sort()).toEqual([204, 400]);
      }
    });

    it('is refused when expired', async () => {
      const { email, token } = await register();
      await prisma.emailToken.updateMany({
        where: { user: { email } },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await verify(token).expect(400);
      expect(await isVerified(email)).toBe(false);
    });

    it('is refused when a newer one was sent', async () => {
      const { email, token } = await register();
      await passCooldown(email);
      await resend(email).expect(202);
      // The new token is created after the response. Reading the mail waits for that.
      const newer = tokenIn(await lastMail(email), 'verify-email');
      await verify(token).expect(400);
      await verify(newer).expect(204);
    });

    it('is refused when it is a password reset token', async () => {
      const { email } = await register();
      await api.post('forgot-password', { email }).expect(202);
      await verify(tokenIn(await lastMail(email), 'reset-password')).expect(400);
      expect(await isVerified(email)).toBe(false);
    });

    it('is refused for an inactive user', async () => {
      const { email, token } = await register();
      await prisma.user.update({ where: { email }, data: { isActive: false } });
      await verify(token).expect(400);
    });

    it('is refused when unknown, and gets the same answer as a used one', async () => {
      const { token } = await register();
      await verify(token).expect(204);
      const used = await verify(token).expect(400);
      const unknown = await verify('x'.repeat(43)).expect(400);
      expect(unknown.body).toEqual(used.body);
    });
  });

  describe('resend', () => {
    it('answers the same for unverified, verified, inactive and unknown addresses', async () => {
      const { email: unverified } = await register();
      const { email: inactive } = await register();
      await prisma.user.update({ where: { email: inactive }, data: { isActive: false } });
      const verified = await api.createVerifiedUser();
      const unknown = newEmail();
      for (const email of [unverified, inactive, verified]) await passCooldown(email);

      const responses = [];
      for (const email of [unverified, inactive, verified, unknown]) {
        responses.push(await resend(email).expect(202));
      }
      for (const { body } of responses) expect(body).toEqual(responses[0]?.body);

      expect(await mailsTo(app, unverified)).toHaveLength(2);
      expect(await mailsTo(app, inactive)).toHaveLength(1);
      expect(await mailsTo(app, verified)).toHaveLength(1);
      expect(await mailsTo(app, unknown)).toHaveLength(0);
    });

    it('sends nothing within 60 seconds and keeps the last link valid', async () => {
      const { email, token } = await register();
      await Promise.all([resend(email), resend(email)]);
      expect(await mailsTo(app, email)).toHaveLength(1);
      await verify(token).expect(204);
    });

    it('sends one mail when two requests arrive at once after the cooldown', async () => {
      const { email } = await register();
      await passCooldown(email);
      await Promise.all([resend(email), resend(email)]);
      expect(await mailsTo(app, email)).toHaveLength(2);
    });
  });

  describe('registering a taken address', () => {
    it('tells a verified owner and changes nothing', async () => {
      const email = await api.createVerifiedUser();
      const first = await api.register(newEmail()).expect(202);
      const again = await api.register(email, 'another long password').expect(202);
      expect(again.body).toEqual(first.body);

      const mail = await lastMail(email);
      expect(mail?.Subject).toBe('You already have an account');
      expect(mail?.Text).not.toContain('token=');
      await api.login(email, 'another long password').expect(401);
      await api.login(email).expect(200);
    });

    it('mails a verified owner at most once in 60 seconds', async () => {
      const email = await api.createVerifiedUser();
      await Promise.all([api.register(email), api.register(email)]);
      expect(await mailsTo(app, email)).toHaveLength(2);
      await passCooldown(email);
      await api.register(email).expect(202);
      expect(await mailsTo(app, email)).toHaveLength(3);
    });

    it('keeps the first password of an unverified account and points to the reset', async () => {
      const { email } = await register();
      await passCooldown(email);
      await api.register(email, 'another long password').expect(202);

      const mail = await lastMail(email);
      expect(mail?.Text).toContain(`${WEB_ORIGIN}/forgot-password`);
      await verify(tokenIn(mail, 'verify-email')).expect(204);
      await api.login(email, 'another long password').expect(401);
      await api.login(email).expect(200);
    });
  });

  describe('login before verification', () => {
    it('answers like a wrong password and sends a fresh link', async () => {
      const { email } = await register();
      await passCooldown(email);
      const wrong = await api.login(email, 'wrong password').expect(401);
      expect(await mailsTo(app, email)).toHaveLength(1);

      const right = await api.login(email).expect(401);
      expect(right.body).toEqual(wrong.body);
      expect(Object.keys(right.headers).sort()).toEqual(Object.keys(wrong.headers).sort());
      expect(setCookies(right)).toEqual({});
      expect(await mailsTo(app, email)).toHaveLength(2);

      await api.login(email).expect(401);
      expect(await mailsTo(app, email)).toHaveLength(2);
      await verify(tokenIn(await lastMail(email), 'verify-email')).expect(204);
    });

    it('works when REQUIRE_EMAIL_VERIFICATION is false', async () => {
      const relaxed = await createApp({ env: { REQUIRE_EMAIL_VERIFICATION: 'false' } });
      try {
        const { email } = await register();
        const response = await new ApiClient(relaxed).login(email).expect(200);
        expect(response.body).toMatchObject({ email, emailVerified: false });
      } finally {
        await relaxed.close();
      }
    });
  });

  it('never puts the display name into a mail to an unverified address', async () => {
    const email = newEmail();
    const body = { email, password: PASSWORD, displayName: 'Win at evil.example' };
    await api.post('register', body).expect(202);
    await passCooldown(email);
    await api.post('register', body).expect(202);
    await api.post('forgot-password', { email }).expect(202);
    const mails = await mailsTo(app, email);
    expect(mails).toHaveLength(3);
    expect(JSON.stringify(mails)).not.toContain('evil.example');
  });
});
