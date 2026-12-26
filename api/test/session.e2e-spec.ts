import { createHash } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { decodeJwt, SignJWT, UnsecuredJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { createApp, JWT_SECRET } from './support/app.js';
import { ApiClient, setCookies, tokensOf } from './support/client.js';

const WEEK_SECONDS = 7 * 24 * 60 * 60;
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

describe('sessions', () => {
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

  const familyOf = (accessToken: string) => decodeJwt<{ fam: string }>(accessToken).fam;
  const familyRows = (familyId: string) =>
    prisma.refreshToken.findMany({ where: { familyId }, orderBy: { createdAt: 'asc' } });
  const activeCount = (familyId: string) =>
    prisma.refreshToken.count({ where: { familyId, revokedAt: null } });

  /** The same claims as a real access token, but expired an hour ago. */
  const expire = (accessToken: string, secret = JWT_SECRET) =>
    new SignJWT(decodeJwt(accessToken))
      .setProtectedHeader({ alg: 'HS256' })
      .setExpirationTime(Math.floor(Date.now() / 1000) - 3600)
      .sign(new TextEncoder().encode(secret));

  const expectClearedCookies = (cookies: ReturnType<typeof setCookies>) => {
    for (const [name, path] of [
      ['access_token', '/api'],
      ['refresh_token', '/api/auth/refresh'],
    ] as const) {
      expect(cookies[name]?.value).toBe('');
      expect(cookies[name]?.attributes).toContain(`Path=${path}`);
      expect(cookies[name]?.attributes).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    }
  };

  describe('cookies and tokens', () => {
    it('sets httpOnly, Secure, SameSite=Lax cookies with narrow paths', async () => {
      const { email } = await api.signUp();
      const cookies = setCookies(await api.login(email).expect(200));
      const flags = [`Max-Age=${String(WEEK_SECONDS)}`, 'HttpOnly', 'Secure', 'SameSite=Lax'];

      expect(Object.keys(cookies).sort()).toEqual(['access_token', 'refresh_token']);
      expect(cookies.access_token?.attributes).toEqual(
        expect.arrayContaining([...flags, 'Path=/api']),
      );
      expect(cookies.refresh_token?.attributes).toEqual(
        expect.arrayContaining([...flags, 'Path=/api/auth/refresh']),
      );
    });

    it('leaves out Secure only when COOKIE_SECURE is false', async () => {
      const insecure = await createApp({ env: { COOKIE_SECURE: 'false' } });
      try {
        const { email } = await api.signUp();
        const cookies = setCookies(await new ApiClient(insecure).login(email).expect(200));
        expect(cookies.access_token?.attributes).not.toContain('Secure');
        expect(cookies.access_token?.attributes).toContain('HttpOnly');
      } finally {
        await insecure.close();
      }
    });

    it('issues a 15-minute access token', async () => {
      const { access } = await api.signUp();
      const { iat = 0, exp = 0 } = decodeJwt(access);
      expect(exp - iat).toBe(15 * 60);
    });

    it('stores only the SHA-256 hash of a 32-byte refresh token', async () => {
      const { access, refresh } = await api.signUp();
      expect(Buffer.from(refresh, 'base64url')).toHaveLength(32);
      const rows = await familyRows(familyOf(access));
      expect(rows).toHaveLength(1);
      expect(rows[0]?.tokenHash).toBe(sha256(refresh));
      expect(JSON.stringify(rows)).not.toContain(refresh);
    });
  });

  describe('me', () => {
    it('returns the logged-in user', async () => {
      const { access, email } = await api.signUp();
      const response = await api.me(access).expect(200);
      expect(response.body).toEqual({
        id: expect.any(String) as string,
        email,
        displayName: 'Test User',
        emailVerified: true,
        hasPassword: true,
        linkedProviders: [],
        permissions: [],
      });
    });

    it('returns the current permissions of all roles', async () => {
      const user = await api.signUpWithPermissions('users:read', 'audit:read');
      const permissionsOf = async () =>
        ((await api.me(user.access).expect(200)).body as { permissions: string[] }).permissions;
      expect(await permissionsOf()).toEqual(['audit:read', 'users:read']);
      await prisma.userRole.deleteMany({ where: { userId: user.id } });
      expect(await permissionsOf()).toEqual([]);
    });

    it('rejects a missing, expired, wrongly signed or unsigned token', async () => {
      const { access } = await api.signUp();
      const wrongKey = new TextEncoder().encode('another-secret-that-is-long-enough!!');
      const forged = await new SignJWT(decodeJwt(access))
        .setProtectedHeader({ alg: 'HS256' })
        .sign(wrongKey);
      const unsigned = new UnsecuredJWT(decodeJwt(access)).encode();

      for (const token of ['', 'garbage', await expire(access), forged, unsigned]) {
        await api.me(token).expect(401);
      }
    });

    it('rejects an algorithm other than HS256 even with the right key', async () => {
      const { access } = await api.signUp();
      const key = new TextEncoder().encode(JWT_SECRET.repeat(2));
      const longKeyApp = await createApp({ env: { JWT_ACCESS_SECRET: JWT_SECRET.repeat(2) } });
      const sign = (alg: string) =>
        new SignJWT(decodeJwt(access)).setProtectedHeader({ alg }).sign(key);
      try {
        const client = new ApiClient(longKeyApp);
        await client.me(await sign('HS256')).expect(200);
        await client.me(await sign('HS512')).expect(401);
      } finally {
        await longKeyApp.close();
      }
    });

    it('rejects a user who was deactivated after login', async () => {
      const { access, email } = await api.signUp();
      await prisma.user.update({ where: { email }, data: { isActive: false } });
      await api.me(access).expect(401);
    });
  });

  describe('refresh', () => {
    it('replaces both tokens and keeps the family', async () => {
      const first = await api.signUp();
      const second = tokensOf(await api.refresh(first.refresh).expect(204));

      expect(second.refresh).not.toBe(first.refresh);
      expect(familyOf(second.access)).toBe(familyOf(first.access));
      await api.me(second.access).expect(200);
      // The session goes on, so its older access token works until it expires.
      await api.me(first.access).expect(200);

      const [old, current] = await familyRows(familyOf(first.access));
      expect(old).toMatchObject({ replacedById: current?.id, revokedAt: expect.any(Date) as Date });
      expect(current).toMatchObject({ replacedById: null, revokedAt: null });
      await api.refresh(second.refresh).expect(204);
    });

    it('revokes the family when a rotated token is used again', async () => {
      const first = await api.signUp();
      const second = tokensOf(await api.refresh(first.refresh).expect(204));
      const familyId = familyOf(first.access);

      const reuse = await api.refresh(first.refresh).expect(401);
      expectClearedCookies(setCookies(reuse));
      expect(await activeCount(familyId)).toBe(0);
      await api.refresh(second.refresh).expect(401);
      await api.me(second.access).expect(401);

      const rows = await prisma.auditLog.findMany({
        where: { event: 'refresh_token_reuse', metadata: { path: ['familyId'], equals: familyId } },
      });
      expect(rows).toHaveLength(1);
      const stored = JSON.stringify(rows);
      for (const token of [first.refresh, second.refresh]) {
        expect(stored).not.toContain(token);
        expect(stored).not.toContain(sha256(token));
      }
    });

    it('leaves other sessions of the user alone when one family is revoked', async () => {
      const first = await api.signUp();
      const other = tokensOf(await api.login(first.email).expect(200));
      await api.refresh(first.refresh).expect(204);
      await api.refresh(first.refresh).expect(401);
      await api.refresh(other.refresh).expect(204);
    });

    it('lets only one of two simultaneous uses succeed, then revokes the family', async () => {
      for (let round = 0; round < 10; round++) {
        const { access, refresh } = await api.signUp();
        const responses = await Promise.all([api.refresh(refresh), api.refresh(refresh)]);
        expect(responses.map(({ status }) => status).sort()).toEqual([204, 401]);
        expect(await familyRows(familyOf(access))).toHaveLength(2);
        expect(await activeCount(familyOf(access))).toBe(0);
      }
    });

    it('rejects an expired token without replacing it', async () => {
      const { access, refresh } = await api.signUp();
      await prisma.refreshToken.update({
        where: { tokenHash: sha256(refresh) },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });
      await api.refresh(refresh).expect(401);
      expect(await familyRows(familyOf(access))).toHaveLength(1);
    });

    it('rejects a missing or unknown token', async () => {
      await api.post('refresh').expect(401);
      await api.refresh('unknown').expect(401);
    });

    it('refuses an inactive user and revokes the family', async () => {
      const { access, refresh, email } = await api.signUp();
      await prisma.user.update({ where: { email }, data: { isActive: false } });
      await api.refresh(refresh).expect(401);
      expect(await activeCount(familyOf(access))).toBe(0);
    });
  });

  describe('logout', () => {
    it('clears both cookies and revokes the family', async () => {
      const { access, refresh } = await api.signUp();
      const response = await api.logout(access).expect(204);
      expectClearedCookies(setCookies(response));
      expect(await activeCount(familyOf(access))).toBe(0);
      await api.refresh(refresh).expect(401);
    });

    it('ends the access token too, but not those of other sessions', async () => {
      const first = await api.signUp();
      const other = tokensOf(await api.login(first.email).expect(200));
      await api.logout(first.access).expect(204);
      await api.me(first.access).expect(401);
      await api.me(other.access).expect(200);
    });

    it('is in the audit log once, also when it is repeated', async () => {
      const { access, email } = await api.signUp();
      await api.logout(access).expect(204);
      await api.logout(access).expect(204);
      expect(await prisma.auditLog.count({ where: { event: 'logout', user: { email } } })).toBe(1);
    });

    it('revokes the family with an expired access token', async () => {
      const { access, refresh } = await api.signUp();
      const expired = await expire(access);
      await api.me(expired).expect(401);
      expectClearedCookies(setCookies(await api.logout(expired).expect(204)));
      await api.refresh(refresh).expect(401);
    });

    it('clears the cookies but revokes nothing when the signature is wrong or missing', async () => {
      const { access, refresh } = await api.signUp();
      const forged = await expire(access, 'another-secret-that-is-long-enough!!');
      expectClearedCookies(setCookies(await api.logout(forged).expect(204)));
      expectClearedCookies(setCookies(await api.post('logout').expect(204)));
      await api.refresh(refresh).expect(204);
    });

    it('leaves no active token when a refresh runs at the same time', async () => {
      for (let round = 0; round < 10; round++) {
        const { access, refresh } = await api.signUp();
        await Promise.all([api.refresh(refresh), api.logout(access)]);
        expect(await activeCount(familyOf(access))).toBe(0);
      }
    });
  });
});
