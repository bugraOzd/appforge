import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { type Access, covers, type RoleGrant, toAccess } from './access.js';
import { ADMIN_ROLE, DEFAULT_ROLE, type Permission } from './permissions.js';

/** The part of the Prisma client this service needs, so a transaction can be passed in. */
type AccessReader = Pick<PrismaService, 'user' | 'role'>;

export const WITH_PERMISSIONS = {
  permissions: { select: { permission: { select: { key: true } } } },
} satisfies Prisma.RoleInclude;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof WITH_PERMISSIONS }>;

export const toGrant = ({
  name,
  permissions,
}: Pick<RoleRow, 'name' | 'permissions'>): RoleGrant => ({
  name,
  permissions: permissions.map(({ permission }) => permission.key).sort(),
});

/** An admin who can log in. An unverified one cannot, or may not own the address. */
export const USABLE_ADMIN = {
  isActive: true,
  emailVerifiedAt: { not: null },
  roles: { some: { role: { name: ADMIN_ROLE } } },
} satisfies Prisma.UserWhereInput;

/**
 * Held until the transaction ends. Everything that changes roles, their permissions, or who has
 * them takes this lock first. Without it, two admins who demote each other at the same time would
 * leave no admin. Where the user lock is needed too, it comes second.
 */
export async function lockAccess(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('access', 0))`;
}

@Injectable()
export class AccessService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Read from the database each time instead of from the access token, so that a change applies
   * to the next request. Returns null for an unknown or inactive user.
   */
  async load(userId: string, reader: AccessReader = this.prisma): Promise<Access | null> {
    if ((await reader.user.count({ where: { id: userId, isActive: true } })) === 0) return null;
    return this.accessOf(userId, reader);
  }

  /** Like `load`, but also for an inactive user. */
  async accessOf(userId: string, reader: AccessReader): Promise<Access> {
    const roles = await reader.role.findMany({
      where: { OR: [{ name: DEFAULT_ROLE }, { users: { some: { userId } } }] },
      include: WITH_PERMISSIONS,
    });
    return toAccess(roles.map(toGrant));
  }

  /**
   * Starts a change to roles or users. The guard has checked the permission already, but the
   * actor may have lost it while this transaction waited for the lock.
   */
  async begin(
    tx: Prisma.TransactionClient,
    actorId: string,
    permission: Permission,
  ): Promise<Access> {
    await lockAccess(tx);
    const actor = await this.load(actorId, tx);
    if (!actor?.permissions.has(permission)) throw new ForbiddenException();
    return actor;
  }

  requireCovers(actor: Access, other: Access): void {
    if (covers(actor, other)) return;
    throw new ForbiddenException('This needs permissions that you do not have');
  }

  /** Call it after a change that can remove an admin. Throwing rolls the change back. */
  async requireUsableAdmin(tx: Prisma.TransactionClient): Promise<void> {
    if ((await tx.user.count({ where: USABLE_ADMIN })) > 0) return;
    throw new ConflictException('This is the last admin');
  }
}
