import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PasswordService } from '../src/auth/password.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createApp } from './support/app.js';
import { ApiClient, newEmail, PASSWORD, setCookies } from './support/client.js';

describe('registration and login', () => {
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

  const findUser = (email: string) => prisma.user.findUniqueOrThrow({ where: { email } });

  describe('register', () => {
    it('stores the lowercased email and an argon2id hash, and does not log the user in', async () => {
      const email = newEmail();
      const response = await api.register(`  ${email.toUpperCase()} `).expect(202);

      expect(setCookies(response)).toEqual({});
      const user = await findUser(email);
      expect(user.passwordHash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=4\$/);
      expect(user.emailVerifiedAt).toBeNull();
    });

    it('answers the same for a taken email and leaves that account unchanged', async () => {
      const email = newEmail();
      const first = await api.register(email).expect(202);
      const before = await findUser(email);
      const second = await api.register(email, 'another long password').expect(202);

      expect(second.body).toEqual(first.body);
      expect(Object.keys(second.headers).sort()).toEqual(Object.keys(first.headers).sort());
      expect(await findUser(email)).toEqual(before);
    });

    it('hashes the password for a taken email too', async () => {
      const email = newEmail();
      await api.register(email).expect(202);
      const hash = vi.spyOn(app.get(PasswordService), 'hash');
      await api.register(email).expect(202);
      expect(hash).toHaveBeenCalledOnce();
      hash.mockRestore();
    });

    it('creates one account when the same email registers twice at once', async () => {
      const email = newEmail();
      const responses = await Promise.all([api.register(email), api.register(email)]);
      expect(responses.map(({ status }) => status)).toEqual([202, 202]);
      expect(await prisma.user.count({ where: { email } })).toBe(1);
    });

    it.each([
      ['a short password', { password: 'short-pw1' }],
      ['a long password', { password: 'x'.repeat(129) }],
      ['a common password', { password: 'Password123' }],
      ['an invalid email', { email: 'not-an-email' }],
      ['a blank name', { displayName: '  ' }],
      ['an unknown field', { isActive: true }],
    ])('rejects %s', async (_, override) => {
      const email = newEmail();
      const body = { email, password: PASSWORD, displayName: 'Test User', ...override };
      await api.post('register', body).expect(400);
      expect(await prisma.user.count({ where: { email } })).toBe(0);
    });

    it('does not echo the rejected password', async () => {
      const body = { email: newEmail(), password: 'Qwerty1234', displayName: 'Test User' };
      const response = await api.post('register', body).expect(400);
      expect(response.text).toContain('too common');
      expect(response.text).not.toContain('Qwerty1234');
    });
  });

  describe('login', () => {
    it('returns the user without the password hash', async () => {
      const email = await api.createVerifiedUser();
      const response = await api.login(email.toUpperCase()).expect(200);
      expect(response.body).toEqual({
        id: (await findUser(email)).id,
        email,
        displayName: 'Test User',
        emailVerified: true,
      });
    });

    it('answers the same for a wrong password, an unknown email and an inactive user', async () => {
      const email = await api.createVerifiedUser();
      const inactive = await api.createVerifiedUser();
      await prisma.user.update({ where: { email: inactive }, data: { isActive: false } });

      const responses = [
        await api.login(email, 'wrong password'),
        await api.login(newEmail()),
        await api.login(inactive),
      ];
      for (const response of responses) {
        expect(response.status).toBe(401);
        expect(response.body).toEqual(responses[0]?.body);
        expect(setCookies(response)).toEqual({});
      }
    });

    it('does not start a session when the password changes while it is being checked', async () => {
      const email = await api.createVerifiedUser();
      const passwords = app.get(PasswordService);
      const verify = vi.spyOn(passwords, 'verify').mockImplementationOnce(async () => {
        await prisma.user.update({ where: { email }, data: { passwordHash: 'changed' } });
        return true;
      });
      await api.login(email).expect(401);
      expect(await prisma.refreshToken.count({ where: { user: { email } } })).toBe(0);
      verify.mockRestore();
    });

    it('rejects an account without a password', async () => {
      const email = newEmail();
      await prisma.user.create({ data: { email, displayName: 'Social only' } });
      await api.login(email).expect(401);
    });

    it('rejects unknown fields', async () => {
      await api.post('login', { email: newEmail(), password: PASSWORD, admin: true }).expect(400);
    });
  });

  describe('audit log', () => {
    it('records login success and failure without the email or a password', async () => {
      const email = await api.createVerifiedUser();
      const unknown = newEmail();
      await api.login(email).set('User-Agent', 'audit-test').expect(200);
      await api.login(email, 'wrong password').set('User-Agent', 'audit-test').expect(401);
      await api.login(unknown).set('User-Agent', 'audit-test').expect(401);

      const rows = await prisma.auditLog.findMany({
        where: { userAgent: 'audit-test' },
        orderBy: { createdAt: 'asc' },
      });
      const { id: userId } = await findUser(email);
      expect(rows).toMatchObject([
        { event: 'login_success', userId, metadata: null },
        { event: 'login_failure', userId, metadata: { reason: 'wrong_password' } },
        { event: 'login_failure', userId: null, metadata: { reason: 'unknown_email' } },
      ]);
      expect(rows.every(({ ip }) => ip)).toBe(true);
      const stored = JSON.stringify(rows);
      for (const secret of [email, unknown, PASSWORD, 'wrong password', '$argon2']) {
        expect(stored).not.toContain(secret);
      }
    });
  });
});
