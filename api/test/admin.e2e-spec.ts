import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { PERMISSIONS } from '../src/roles/permissions.js';
import { createApp } from './support/app.js';
import { ApiClient, newEmail, type TestUser } from './support/client.js';

interface UserBody {
  id: string;
  email: string;
  roles: { id: string; name: string }[];
}
interface RoleBody {
  id: string;
  name: string;
  permissions: string[];
}

describe('admin endpoints', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;
  let prisma: PrismaService;
  let admin: TestUser;
  let adminRoleId: string;
  let userRoleId: string;

  beforeAll(async () => {
    app = await createApp();
    api = new ApiClient(app);
    prisma = app.get(PrismaService);
    admin = await api.signUpWithRoles('admin');
    adminRoleId = (await prisma.role.findUniqueOrThrow({ where: { name: 'admin' } })).id;
    userRoleId = (await prisma.role.findUniqueOrThrow({ where: { name: 'user' } })).id;
  });

  afterAll(async () => {
    await app.close();
  });

  const setRoles = (actor: TestUser, userId: string, ...roleIds: string[]) =>
    api.send('put', `users/${userId}/roles`, actor, { roleIds });
  const setPermissions = (actor: TestUser, roleId: string, ...permissions: string[]) =>
    api.send('put', `roles/${roleId}/permissions`, actor, { permissions });
  const rolesOf = async (userId: string) =>
    (await prisma.userRole.findMany({ where: { userId }, include: { role: true } }))
      .map(({ role }) => role.name)
      .sort();
  const auditOf = (actor: TestUser, event: string) =>
    prisma.auditLog.findMany({ where: { userId: actor.id, event }, orderBy: { createdAt: 'asc' } });

  describe('users', () => {
    it('lists users in pages, newest first, without secrets', async () => {
      const first = await api.signUpWithRoles();
      const second = await api.signUpWithRoles('admin');
      const response = await api.send('get', 'users?pageSize=100', admin).expect(200);
      const { items, total } = response.body as { items: UserBody[]; total: number };

      expect(total).toBeGreaterThanOrEqual(3);
      const position = (id: string) => items.findIndex((item) => item.id === id);
      expect(position(second.id)).toBeGreaterThanOrEqual(0);
      expect(position(second.id)).toBeLessThan(position(first.id));
      expect(items[position(second.id)]).toEqual({
        id: second.id,
        email: second.email,
        displayName: 'Test User',
        emailVerified: true,
        isActive: true,
        createdAt: expect.any(String) as string,
        roles: [{ id: adminRoleId, name: 'admin' }],
      });
      expect(response.text).not.toContain('argon2');

      const page = await api.send('get', 'users?page=2&pageSize=1', admin).expect(200);
      expect((page.body as { items: UserBody[] }).items).toHaveLength(1);
    });

    it.each(['page=0', 'pageSize=101', 'pageSize=x', 'sort=email'])(
      'rejects the query %s',
      async (query) => {
        await api.send('get', `users?${query}`, admin).expect(400);
        await api.send('get', `audit?${query}`, admin).expect(400);
      },
    );

    it('changes the display name', async () => {
      const user = await api.signUpWithRoles();
      const body = { displayName: '  New Name ' };
      const response = await api.send('patch', `users/${user.id}`, admin, body).expect(200);
      expect(response.body).toMatchObject({ displayName: 'New Name', isActive: true });
      await api.refresh(user.refresh).expect(204);
    });

    it('rejects unknown fields, an empty change and a bad ID', async () => {
      const { id } = await api.signUpWithRoles();
      for (const body of [{}, { email: newEmail() }, { passwordHash: 'x' }, { isActive: 'no' }]) {
        await api.send('patch', `users/${id}`, admin, body).expect(400);
      }
      await api.send('patch', 'users/1', admin, { isActive: false }).expect(400);
      await api.send('patch', `users/${randomUUID()}`, admin, { isActive: false }).expect(404);
    });

    it('ends all sessions of a deactivated user, also after activating again', async () => {
      const user = await api.signUpWithRoles();
      await api.send('patch', `users/${user.id}`, admin, { isActive: false }).expect(200);
      await api.me(user.access).expect(401);
      await api.login(user.email).expect(401);

      await api.send('patch', `users/${user.id}`, admin, { isActive: true }).expect(200);
      await api.refresh(user.refresh).expect(401);
      await api.login(user.email).expect(200);

      for (const event of ['user_deactivated', 'user_activated']) {
        const rows = await auditOf(admin, event);
        expect(rows.at(-1)?.metadata).toEqual({ targetUserId: user.id });
      }
    });
  });

  describe('roles of a user', () => {
    it('replaces them and audits what changed', async () => {
      const user = await api.signUpWithRoles();
      const [a, b] = [await api.createRole('users:read'), await api.createRole()];
      const first = await setRoles(admin, user.id, a.id, a.id).expect(200);
      expect((first.body as UserBody).roles).toEqual([{ id: a.id, name: a.name }]);
      await api.send('get', 'users', user).expect(200);

      await setRoles(admin, user.id, b.id).expect(200);
      expect(await rolesOf(user.id)).toEqual([b.name]);
      await api.send('get', 'users', user).expect(403);

      // No change, so no audit row.
      await setRoles(admin, user.id, b.id).expect(200);
      const rows = (await auditOf(admin, 'user_roles_changed')).map(({ metadata }) => metadata);
      expect(rows.slice(-2)).toEqual([
        { targetUserId: user.id, added: [a.name], removed: [] },
        { targetUserId: user.id, added: [b.name], removed: [a.name] },
      ]);
    });

    it('rejects an unknown role, the default role and an unknown user', async () => {
      const user = await api.signUpWithRoles();
      await setRoles(admin, user.id, randomUUID()).expect(400);
      await setRoles(admin, user.id, userRoleId).expect(400);
      await setRoles(admin, user.id, 'admin').expect(400);
      await setRoles(admin, randomUUID(), adminRoleId).expect(404);
      expect(await rolesOf(user.id)).toEqual([]);
    });

    it('gives no role to an account whose email is not verified', async () => {
      const email = newEmail();
      await api.register(email).expect(202);
      const { id } = await prisma.user.findUniqueOrThrow({ where: { email } });
      await setRoles(admin, id, adminRoleId).expect(409);
      expect(await rolesOf(id)).toEqual([]);
    });
  });

  describe('roles', () => {
    it('lists them with their permissions', async () => {
      const response = await api.send('get', 'roles', admin).expect(200);
      const roles = response.body as RoleBody[];
      expect(roles.find(({ name }) => name === 'admin')).toEqual({
        id: adminRoleId,
        name: 'admin',
        description: 'Has every permission',
        permissions: [...PERMISSIONS].sort(),
      });
      expect(roles.find(({ name }) => name === 'user')?.permissions).toEqual([]);
    });

    it('creates one, changes its permissions and audits both', async () => {
      const name = `support-${randomUUID().slice(0, 8)}`;
      const created = await api
        .send('post', 'roles', admin, { name, permissions: ['users:read', 'users:read'] })
        .expect(201);
      const role = created.body as RoleBody;
      expect(role).toMatchObject({ name, description: null, permissions: ['users:read'] });
      await api.send('post', 'roles', admin, { name }).expect(409);

      const changed = await setPermissions(admin, role.id, 'audit:read').expect(200);
      expect((changed.body as RoleBody).permissions).toEqual(['audit:read']);

      expect((await auditOf(admin, 'role_created')).at(-1)?.metadata).toEqual({
        roleId: role.id,
        role: name,
        permissions: ['users:read'],
      });
      expect((await auditOf(admin, 'role_permissions_changed')).at(-1)?.metadata).toEqual({
        roleId: role.id,
        role: name,
        added: ['audit:read'],
        removed: ['users:read'],
      });
    });

    it('rejects bad names, unknown permissions and unknown fields', async () => {
      for (const body of [
        { name: 'Admin' },
        { name: '' },
        { name: 'x'.repeat(51) },
        { name: 'ok', permissions: ['users:delete'] },
        { name: 'ok', id: randomUUID() },
      ]) {
        await api.send('post', 'roles', admin, body).expect(400);
      }
      await setPermissions(admin, randomUUID()).expect(404);
    });

    it('never changes the admin role', async () => {
      await setPermissions(admin, adminRoleId, 'users:read').expect(409);
      await api.send('post', 'roles', admin, { name: 'admin' }).expect(409);
    });
  });

  describe('escalation by a user who is not an admin', () => {
    it('cannot hand out the admin role, to themselves or others', async () => {
      const manager = await api.signUpWithPermissions('roles:manage');
      const friend = await api.signUpWithRoles();
      const before = await rolesOf(manager.id);
      const ownRoles = await prisma.userRole.findMany({ where: { userId: manager.id } });
      await setRoles(
        manager,
        manager.id,
        adminRoleId,
        ...ownRoles.map(({ roleId }) => roleId),
      ).expect(403);
      await setRoles(manager, friend.id, adminRoleId).expect(403);
      expect(await rolesOf(manager.id)).toEqual(before);
      expect(await rolesOf(friend.id)).toEqual([]);
    });

    it('cannot hand out the admin role with every permission but without the role', async () => {
      const deputy = await api.signUpWithPermissions(...PERMISSIONS);
      await setRoles(deputy, deputy.id, adminRoleId).expect(403);
      await setRoles(deputy, admin.id).expect(403);
      await api.send('patch', `users/${admin.id}`, deputy, { isActive: false }).expect(403);
    });

    it('cannot hand out or take away permissions they do not have', async () => {
      const manager = await api.signUpWithPermissions('roles:manage', 'users:read');
      const strong = await api.createRole('users:write');
      const weak = await api.createRole('users:read');
      const user = await api.signUpWithRoles();
      const other = await api.signUpWithRoles(strong.name);

      await setRoles(manager, user.id, strong.id).expect(403);
      await setRoles(manager, other.id).expect(403);
      await setPermissions(manager, weak.id, 'users:read', 'users:write').expect(403);
      await setPermissions(manager, userRoleId, 'users:write').expect(403);
      await setPermissions(manager, strong.id).expect(403);
      const body = { name: `r-${randomUUID().slice(0, 8)}`, permissions: ['audit:read'] };
      await api.send('post', 'roles', manager, body).expect(403);

      // What they do have can be passed on.
      await setRoles(manager, user.id, weak.id).expect(200);
      await setPermissions(manager, weak.id).expect(200);
    });

    it('cannot change the roles of a user who may do more, not even harmless ones', async () => {
      const manager = await api.signUpWithPermissions('roles:manage');
      const harmless = await api.createRole();
      const target = await api.signUpWithRoles('admin');
      await setRoles(manager, target.id, adminRoleId, harmless.id).expect(403);
      expect(await rolesOf(target.id)).toEqual(['admin']);

      const auditor = await api.signUpWithPermissions('audit:read');
      const { roleId } = await prisma.userRole.findFirstOrThrow({ where: { userId: auditor.id } });
      await setRoles(admin, auditor.id, roleId, harmless.id).expect(200);
      await setRoles(manager, auditor.id, roleId).expect(403);
      expect(await rolesOf(auditor.id)).toContain(harmless.name);
    });

    it('cannot change a user who may do more', async () => {
      const writer = await api.signUpWithPermissions('users:write');
      const auditor = await api.signUpWithPermissions('audit:read');
      for (const { id } of [admin, auditor]) {
        for (const body of [{ isActive: false }, { displayName: 'Changed' }]) {
          await api.send('patch', `users/${id}`, writer, body).expect(403);
        }
      }
      const plain = await api.signUpWithRoles();
      await api.send('patch', `users/${plain.id}`, writer, { isActive: false }).expect(200);
    });
  });

  it('returns the audit log, newest first', async () => {
    const target = await api.signUpWithRoles();
    await api.send('patch', `users/${target.id}`, admin, { isActive: false }).expect(200);
    const response = await api.send('get', 'audit?pageSize=100', admin).expect(200);
    const { items, total } = response.body as {
      items: { createdAt: string; metadata: object | null }[];
      total: number;
    };
    expect(total).toBeGreaterThanOrEqual(items.length);
    const times = items.map(({ createdAt }) => createdAt);
    expect(times).toEqual([...times].sort().reverse());
    expect(items).toContainEqual(
      expect.objectContaining({
        event: 'user_deactivated',
        userId: admin.id,
        metadata: { targetUserId: target.id },
      }),
    );
  });
});
