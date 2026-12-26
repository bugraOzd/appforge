import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { USABLE_ADMIN } from '../src/roles/access.service.js';
import { createApp } from './support/app.js';
import { ApiClient, type TestUser } from './support/client.js';

/** Has its own database, because admins of other test files would count too. */
describe('last admin', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp({ env: { DATABASE_URL: inject('isolatedDatabaseUrls').lastAdmin } });
    api = new ApiClient(app);
    prisma = app.get(PrismaService);
  });

  beforeEach(async () => {
    await prisma.userRole.deleteMany();
  });

  afterAll(async () => {
    await app.close();
  });

  const demote = (actor: TestUser, { id }: TestUser) =>
    api.send('put', `users/${id}/roles`, actor, { roleIds: [] });
  const deactivate = (actor: TestUser, { id }: TestUser) =>
    api.send('patch', `users/${id}`, actor, { isActive: false });
  const usableAdmins = () => prisma.user.count({ where: USABLE_ADMIN });

  it.each([
    ['demoted', demote],
    ['deactivated', deactivate],
  ])('cannot be %s', async (_, remove) => {
    const admin = await api.signUpWithRoles('admin');
    await remove(admin, admin).expect(409);
    await api.send('get', 'users', admin).expect(200);
    await api.refresh(admin.refresh).expect(204);
    expect(
      await prisma.auditLog.count({ where: { userId: admin.id, event: 'user_roles_changed' } }),
    ).toBe(0);
  });

  it('can be removed once there is another one', async () => {
    const [first, second] = [
      await api.signUpWithRoles('admin'),
      await api.signUpWithRoles('admin'),
    ];
    await demote(first, first).expect(200);
    await demote(second, second).expect(409);
  });

  it('does not count admins who are inactive or not verified', async () => {
    const admin = await api.signUpWithRoles('admin');
    const [inactive, unverified] = [
      await api.signUpWithRoles('admin'),
      await api.signUpWithRoles('admin'),
    ];
    await prisma.user.update({ where: { id: inactive.id }, data: { isActive: false } });
    await prisma.user.update({ where: { id: unverified.id }, data: { emailVerifiedAt: null } });
    await demote(admin, admin).expect(409);
  });

  it.each([
    ['demote', demote],
    ['deactivate', deactivate],
  ])('leaves one when two admins %s each other at the same time', async (_, remove) => {
    const [a, b] = [await api.signUpWithRoles('admin'), await api.signUpWithRoles('admin')];
    const { id: roleId } = await prisma.role.findUniqueOrThrow({ where: { name: 'admin' } });
    const both = [a.id, b.id];
    for (let round = 0; round < 10; round++) {
      await prisma.user.updateMany({ where: { id: { in: both } }, data: { isActive: true } });
      await prisma.userRole.createMany({
        data: both.map((userId) => ({ userId, roleId })),
        skipDuplicates: true,
      });
      const responses = await Promise.all([remove(a, b), remove(b, a)]);
      // The slower one is not an admin any more, which either the guard or the transaction sees.
      const statuses = responses.map(({ status }) => status).sort();
      expect(statuses[0]).toBe(200);
      expect([401, 403]).toContain(statuses[1]);
      expect(await usableAdmins()).toBe(1);
    }
  });
});
