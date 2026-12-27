import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, inject, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PERMISSIONS } from '../src/roles/permissions.js';
import { SeedService } from '../src/roles/seed.service.js';
import { createApp } from './support/app.js';
import { ApiClient, newEmail, PASSWORD, tokensOf } from './support/client.js';
import { LogCollector } from './support/logs.js';
import { mailsTo, tokenIn } from './support/mailpit.js';

/** Has its own database, because the seed does nothing when any admin exists. */
describe('seed', () => {
  const apps: INestApplication<Server>[] = [];
  let logs: LogCollector;
  let api: ApiClient;
  let prisma: PrismaService;

  /** Starts an app with this SEED_ADMIN_EMAIL, without running the seed. */
  const start = async (email = '') => {
    const env = { DATABASE_URL: inject('isolatedDatabaseUrls').seed, SEED_ADMIN_EMAIL: email };
    const app = await createApp({ env, seed: false });
    app.useLogger(logs);
    apps.push(app);
    return app;
  };
  const seed = async (email?: string) => {
    const app = await start(email);
    await app.get(SeedService).run();
    return app;
  };
  const adminEmails = async () => {
    const where = { roles: { some: { role: { name: 'admin' } } } };
    return (await prisma.user.findMany({ where })).map(({ email }) => email);
  };

  beforeEach(async () => {
    logs = new LogCollector();
    const app = await start();
    api = new ApiClient(app);
    prisma = app.get(PrismaService);
    await prisma.userRole.deleteMany();
    await prisma.role.deleteMany();
    await prisma.permission.deleteMany();
  });

  afterEach(async () => {
    for (const app of apps.splice(0)) await app.close();
  });

  it('adds the roles and permissions, also when several run at once', async () => {
    const app = await start();
    await Promise.all([1, 2, 3].map(() => app.get(SeedService).run()));
    const roles = await prisma.role.findMany({
      include: { permissions: { include: { permission: true } } },
      orderBy: { name: 'asc' },
    });
    expect(roles.map(({ name }) => name)).toEqual(['admin', 'user']);
    const [adminKeys, userKeys] = roles.map(({ permissions }) =>
      permissions.map(({ permission }) => permission.key).sort(),
    );
    expect(adminKeys).toEqual([...PERMISSIONS].sort());
    expect(userKeys).toEqual([]);
    expect(await adminEmails()).toEqual([]);
  });

  it('gives a new permission to the admin role and leaves other roles alone', async () => {
    await seed();
    const custom = await api.createRole('users:read');
    await prisma.permission.delete({ where: { key: 'audit:read' } });
    await seed();
    const keysOf = (name: string) => prisma.rolePermission.count({ where: { role: { name } } });
    expect(await keysOf('admin')).toBe(PERMISSIONS.length);
    expect(await keysOf(custom.name)).toBe(1);
    expect(await keysOf('user')).toBe(0);
  });

  it('denies everything while the database is not seeded', async () => {
    await api.send('get', 'users', await api.signUp()).expect(403);
  });

  it('creates an admin who sets the password through the reset mail', async () => {
    const email = newEmail();
    const app = await seed(email.toUpperCase());
    expect(await prisma.user.findUnique({ where: { email } })).toMatchObject({
      passwordHash: null,
      emailVerifiedAt: null,
    });
    // Registering the address must not set a password.
    await api.register(email, 'a password of someone else').expect(202);
    await api.login(email, 'a password of someone else').expect(401);

    const client = new ApiClient(app);
    await client.post('forgot-password', { email }).expect(202);
    const reset = (await mailsTo(app, email)).find(({ Text }) => Text.includes('/reset-password#'));
    const token = tokenIn(reset, 'reset-password');
    await client.post('reset-password', { token, password: PASSWORD }).expect(204);
    const tokens = tokensOf(await client.login(email).expect(200));
    await client.send('get', 'users', tokens).expect(200);

    expect(
      await prisma.auditLog.findFirst({ where: { event: 'user_roles_changed' } }),
    ).toMatchObject({
      userId: null,
      metadata: { source: 'seed', added: ['admin'], removed: [] },
    });
    expect(logs.lines.join('\n').toLowerCase()).not.toContain(email);
  });

  it('makes an existing verified account an admin', async () => {
    const { email } = await api.signUp();
    await seed(email);
    expect(await adminEmails()).toEqual([email]);
  });

  it('refuses an account that someone registered but did not verify', async () => {
    const email = newEmail();
    await api.register(email).expect(202);
    await seed(email);
    expect(await adminEmails()).toEqual([]);
    expect(logs.lines.join('\n')).toContain('No admin was created');
  });

  it('does nothing when an admin can log in', async () => {
    await seed();
    const { email } = await api.signUpWithRoles('admin');
    const { email: other } = await api.signUp();
    await seed(other);
    await seed(newEmail());
    expect(await adminEmails()).toEqual([email]);
  });

  it('replaces an address that nobody has claimed', async () => {
    const [typo, correct] = [newEmail(), newEmail()];
    await seed(typo);
    await seed(typo);
    expect(await adminEmails()).toEqual([typo]);
    await seed(correct);
    expect(await adminEmails()).toEqual([correct]);
  });
});
