import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { RefreshTokenService } from '../auth/refresh-token.service.js';
import type { ClientInfo } from '../common/client-info.js';
import { type Page, type PageQuery, toRange } from '../common/page.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import { lockUser } from '../prisma/lock-user.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { difference, toAccess } from '../roles/access.js';
import { AccessService, toGrant, WITH_PERMISSIONS } from '../roles/access.service.js';
import { DEFAULT_ROLE } from '../roles/permissions.js';
import type { SetRolesDto, UpdateUserDto, UserDetailsResponse } from './users.dto.js';

const WITH_ROLES = {
  roles: {
    select: { role: { select: { id: true, name: true } } },
    orderBy: { role: { name: 'asc' } },
  },
} satisfies Prisma.UserInclude;

type UserWithRoles = Prisma.UserGetPayload<{ include: typeof WITH_ROLES }>;

/** What admins do with the accounts of other people. */
@Injectable()
export class UserAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly audit: AuditService,
  ) {}

  async list(query: PageQuery): Promise<Page<UserDetailsResponse>> {
    const [users, total] = await Promise.all([
      this.prisma.user.findMany({
        ...toRange(query),
        include: WITH_ROLES,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.user.count(),
    ]);
    return { items: users.map(toUserDetails), total };
  }

  async update(
    actorId: string,
    userId: string,
    changes: UpdateUserDto,
    client: ClientInfo,
  ): Promise<UserDetailsResponse> {
    return this.prisma.$transaction(async (tx) => {
      const actor = await this.access.begin(tx, actorId, 'users:write');
      await lockUser(tx, userId);
      const user = await this.find(tx, userId);
      this.access.requireCovers(actor, await this.access.accessOf(userId, tx));

      const updated = await tx.user.update({
        where: { id: userId },
        data: changes,
        include: WITH_ROLES,
      });
      if (updated.isActive !== user.isActive) {
        if (!updated.isActive) {
          await this.access.requireUsableAdmin(tx);
          await this.refreshTokens.revokeAll(tx, userId);
        }
        await this.audit.record(
          {
            event: updated.isActive ? 'user_activated' : 'user_deactivated',
            userId: actorId,
            client,
            metadata: { targetUserId: userId },
          },
          tx,
        );
      }
      return toUserDetails(updated);
    });
  }

  /** Replaces all assigned roles. */
  async setRoles(
    actorId: string,
    userId: string,
    { roleIds }: SetRolesDto,
    client: ClientInfo,
  ): Promise<UserDetailsResponse> {
    return this.prisma.$transaction(async (tx) => {
      const actor = await this.access.begin(tx, actorId, 'roles:manage');
      const user = await this.find(tx, userId);
      this.access.requireCovers(actor, await this.access.accessOf(userId, tx));
      const before = user.roles.map(({ role }) => role.id);
      const { added, removed } = difference(before, roleIds);
      if (added.length === 0 && removed.length === 0) return toUserDetails(user);

      const changed = await tx.role.findMany({
        where: { id: { in: [...added, ...removed] } },
        include: WITH_PERMISSIONS,
      });
      if (changed.length < added.length + removed.length) {
        throw new BadRequestException('roleIds: contains a role that does not exist');
      }
      if (changed.some(({ name }) => name === DEFAULT_ROLE)) {
        throw new BadRequestException(`roleIds: every user has the role "${DEFAULT_ROLE}" already`);
      }
      this.access.requireCovers(actor, toAccess(changed.map(toGrant)));
      if (added.length > 0 && !user.emailVerifiedAt) {
        // Someone else may have registered the address and chosen the password.
        throw new ConflictException('This user has to verify the email first');
      }

      await tx.userRole.deleteMany({ where: { userId, roleId: { in: removed } } });
      await tx.userRole.createMany({ data: added.map((roleId) => ({ userId, roleId })) });
      const namesOf = (ids: string[]) =>
        changed.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
      if (removed.length > 0) await this.access.requireUsableAdmin(tx);
      await this.audit.record(
        {
          event: 'user_roles_changed',
          userId: actorId,
          client,
          metadata: { targetUserId: userId, added: namesOf(added), removed: namesOf(removed) },
        },
        tx,
      );
      return toUserDetails(await this.find(tx, userId));
    });
  }

  private async find(tx: Prisma.TransactionClient, id: string): Promise<UserWithRoles> {
    const user = await tx.user.findUnique({ where: { id }, include: WITH_ROLES });
    if (!user) throw new NotFoundException('This user does not exist');
    return user;
  }
}

function toUserDetails(user: UserWithRoles): UserDetailsResponse {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    emailVerified: user.emailVerifiedAt !== null,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    roles: user.roles.map(({ role }) => role),
  };
}
