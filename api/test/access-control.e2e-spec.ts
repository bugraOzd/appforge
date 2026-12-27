import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import { Controller, Get, type INestApplication, Logger } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AuditService } from '../src/audit/audit.service.js';
import { Public } from '../src/auth/auth.decorators.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { lockAccess } from '../src/roles/access.service.js';
import { RequirePermissions, Roles } from '../src/roles/roles.decorators.js';
import { createApp } from './support/app.js';
import { ApiClient } from './support/client.js';

@Controller('guarded')
@RequirePermissions('users:read')
class GuardedController {
  @Get('class')
  classOnly(): string {
    return 'reached';
  }

  @RequirePermissions('audit:read')
  @Get('both')
  classAndMethod(): string {
    return 'reached';
  }

  @Roles('admin', 'auditor')
  @Get('role')
  role(): string {
    return 'reached';
  }

  @Public()
  @Get('public')
  publicByMistake(): string {
    return 'reached';
  }
}

describe('access control', () => {
  let app: INestApplication<Server>;
  let api: ApiClient;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createApp({ controllers: [GuardedController] });
    api = new ApiClient(app);
    prisma = app.get(PrismaService);
    await prisma.role.create({ data: { name: 'auditor' } });
  });

  afterAll(async () => {
    await app.close();
  });

  const ADMIN_ROUTES = [
    ['get', 'users', 'users:read'],
    ['patch', `users/${randomUUID()}`, 'users:write'],
    ['put', `users/${randomUUID()}/roles`, 'roles:manage'],
    ['get', 'roles', 'roles:manage'],
    ['post', 'roles', 'roles:manage'],
    ['put', `roles/${randomUUID()}/permissions`, 'roles:manage'],
    ['get', 'audit', 'audit:read'],
  ] as const;

  describe.each(ADMIN_ROUTES)('%s /api/%s', (method, path, permission) => {
    it('answers 401 without a session and 403 without the permission', async () => {
      await api.send(method, path, undefined, {}).expect(401);
      await api.send(method, path, await api.signUp(), {}).expect(403);

      const others = (['users:read', 'users:write', 'roles:manage', 'audit:read'] as const).filter(
        (other) => other !== permission,
      );
      await api.send(method, path, await api.signUpWithPermissions(...others), {}).expect(403);
    });

    it('lets a user with only this permission through', async () => {
      const user = await api.signUpWithPermissions(permission);
      const { status } = await api.send(method, path, user, {});
      // The empty body is not valid, but validation comes after the guards.
      expect(status).toBe(method === 'get' ? 200 : 400);
    });
  });

  it.each(ADMIN_ROUTES.filter(([method]) => method !== 'get'))(
    'rejects %s /api/%s without the X-Requested-With header',
    async (method, path) => {
      const admin = await api.signUpWithRoles('admin');
      await api.send(method, path, admin, {}).unset('X-Requested-With').expect(403);
    },
  );

  it('adds the requirements of a method to those of its class', async () => {
    const reader = await api.signUpWithPermissions('users:read');
    await api.send('get', 'guarded/class', reader).expect(200);
    await api.send('get', 'guarded/both', reader).expect(403);
    const auditor = await api.signUpWithPermissions('audit:read');
    await api.send('get', 'guarded/both', auditor).expect(403);
    const both = await api.signUpWithPermissions('users:read', 'audit:read');
    await api.send('get', 'guarded/both', both).expect(200);
  });

  it('needs one of the roles in @Roles()', async () => {
    const reader = await api.signUpWithPermissions('users:read');
    await api.send('get', 'guarded/role', reader).expect(403);
    const { name } = await api.createRole('users:read');
    await api.send('get', 'guarded/role', await api.signUpWithRoles(name, 'auditor')).expect(200);
    await api.send('get', 'guarded/role', await api.signUpWithRoles('admin')).expect(200);
  });

  it('stays closed when a route with requirements is also marked public', async () => {
    await api.send('get', 'guarded/public').expect(401);
  });

  it('applies a removed role to the next request with the same access token', async () => {
    const admin = await api.signUpWithRoles('admin');
    await api.send('get', 'users', admin).expect(200);
    await prisma.userRole.deleteMany({ where: { userId: admin.id } });
    await api.send('get', 'users', admin).expect(403);
  });

  it('checks the permission again after waiting for another change', async () => {
    const manager = await api.signUpWithPermissions('roles:manage');
    const name = `late-${randomUUID().slice(0, 8)}`;
    const waiting = async () => {
      const [row] = await prisma.$queryRaw<{ count: number }[]>`
        SELECT count(*)::int AS count FROM pg_locks l JOIN pg_database d ON d.oid = l.database
        WHERE d.datname = current_database() AND l.locktype = 'advisory' AND NOT l.granted`;
      return row?.count;
    };

    const response = await prisma.$transaction(async (tx) => {
      await lockAccess(tx);
      // Passes the guard, then waits for the lock.
      const pending = api.send('post', 'roles', manager, { name }).then(({ status }) => status);
      await expect.poll(waiting).toBeGreaterThan(0);
      await tx.userRole.deleteMany({ where: { userId: manager.id } });
      return { pending };
    });
    expect(await response.pending).toBe(403);
    expect(await prisma.role.count({ where: { name } })).toBe(0);
  });

  it('answers 401 to a copied token of an admin whose session has ended', async () => {
    const loggedOut = await api.signUpWithRoles('admin');
    await api.send('get', 'users', loggedOut).expect(200);
    await api.logout(loggedOut.access).expect(204);
    await api.send('get', 'users', loggedOut).expect(401);

    const expired = await api.signUpWithRoles('admin');
    await prisma.refreshToken.updateMany({
      where: { userId: expired.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await api.send('get', 'users', expired).expect(401);
  });

  describe('audit rows for refused requests', () => {
    const refusals = (userId: string) =>
      prisma.auditLog.findMany({ where: { userId, event: 'access_denied' } });

    it('records a refusal by the guard', async () => {
      const user = await api.signUpWithPermissions('users:read');
      await api.send('patch', `users/${randomUUID()}?x=private`, user, {}).expect(403);
      expect(await refusals(user.id)).toMatchObject([
        {
          metadata: { method: 'PATCH', route: '/api/users/:id' },
          ip: expect.any(String) as string,
        },
      ]);
    });

    it('records a refusal by a service, although its transaction is rolled back', async () => {
      const manager = await api.signUpWithPermissions('roles:manage');
      const body = { name: `role-${randomUUID().slice(0, 8)}`, permissions: ['audit:read'] };
      await api.send('post', 'roles', manager, body).expect(403);
      expect(await refusals(manager.id)).toHaveLength(1);
    });

    it('records nothing for 401 or a missing X-Requested-With header', async () => {
      const admin = await api.signUpWithRoles('admin');
      // Not the rows of other users, because other test files write some at the same time.
      const where = { event: 'access_denied', OR: [{ userId: admin.id }, { userId: null }] };
      const before = await prisma.auditLog.count({ where });
      await api.send('get', 'users').expect(401);
      await api.send('post', 'roles', admin, {}).unset('X-Requested-With').expect(403);
      expect(await prisma.auditLog.count({ where })).toBe(before);
    });

    it('still answers 403 when the row cannot be written', async () => {
      const user = await api.signUp();
      const record = vi.spyOn(app.get(AuditService), 'record').mockRejectedValue(new Error('down'));
      const log = vi.spyOn(Logger.prototype, 'error').mockReturnValue();
      try {
        await api.send('get', 'users', user).expect(403);
        expect(record).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledWith('Could not record a refused request (Error)');
      } finally {
        log.mockRestore();
        record.mockRestore();
      }
    });
  });

  it('answers 401 to a deactivated admin', async () => {
    const admin = await api.signUpWithRoles('admin');
    await prisma.user.update({ where: { id: admin.id }, data: { isActive: false } });
    await api.send('get', 'users', admin).expect(401);
  });

  it('gives every user the permissions of the default role', async () => {
    const user = await api.signUp();
    await api.send('get', 'audit', user).expect(403);
    const grant = {
      role: { connect: { name: 'user' } },
      permission: { connect: { key: 'audit:read' } },
    };
    const { roleId, permissionId } = await prisma.rolePermission.create({ data: grant });
    try {
      await api.send('get', 'audit', user).expect(200);
    } finally {
      await prisma.rolePermission.delete({
        where: { roleId_permissionId: { roleId, permissionId } },
      });
    }
  });
});
