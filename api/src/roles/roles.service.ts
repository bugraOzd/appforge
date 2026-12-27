import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { ClientInfo } from '../common/client-info.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { isUniqueViolation } from '../prisma/unique-violation.js';
import { difference, toAccess } from './access.js';
import { AccessService, toGrant, WITH_PERMISSIONS } from './access.service.js';
import { ADMIN_ROLE, type Permission } from './permissions.js';
import type { CreateRoleDto, RoleResponse, SetPermissionsDto } from './roles.dto.js';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleResponse[]> {
    const roles = await this.prisma.role.findMany({
      include: WITH_PERMISSIONS,
      orderBy: { name: 'asc' },
    });
    return roles.map(toRoleResponse);
  }

  async create(
    actorId: string,
    { name, description, permissions }: CreateRoleDto,
    client: ClientInfo,
  ): Promise<RoleResponse> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const actor = await this.access.begin(tx, actorId, 'roles:manage');
        this.access.requireCovers(actor, toAccess([{ name, permissions }]));
        const role = await tx.role.create({
          data: { name, description, permissions: { create: permissions.map(byKey) } },
          include: WITH_PERMISSIONS,
        });
        await this.audit.record(
          {
            event: 'role_created',
            userId: actorId,
            client,
            metadata: { roleId: role.id, role: name, permissions },
          },
          tx,
        );
        return toRoleResponse(role);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('This name is taken');
      throw error;
    }
  }

  async setPermissions(
    actorId: string,
    roleId: string,
    { permissions }: SetPermissionsDto,
    client: ClientInfo,
  ): Promise<RoleResponse> {
    return this.prisma.$transaction(async (tx) => {
      const actor = await this.access.begin(tx, actorId, 'roles:manage');
      const role = await tx.role.findUnique({
        where: { id: roleId },
        include: WITH_PERMISSIONS,
      });
      if (!role) throw new NotFoundException('This role does not exist');
      if (role.name === ADMIN_ROLE) {
        throw new ConflictException('The admin role always has every permission');
      }

      const { added, removed } = difference<string>(toGrant(role).permissions, permissions);
      if (added.length === 0 && removed.length === 0) return toRoleResponse(role);
      this.access.requireCovers(
        actor,
        toAccess([{ name: role.name, permissions: [...added, ...removed] }]),
      );

      const updated = await tx.role.update({
        where: { id: roleId },
        data: { permissions: { deleteMany: {}, create: permissions.map(byKey) } },
        include: WITH_PERMISSIONS,
      });
      await this.audit.record(
        {
          event: 'role_permissions_changed',
          userId: actorId,
          client,
          metadata: { roleId, role: role.name, added, removed },
        },
        tx,
      );
      return toRoleResponse(updated);
    });
  }
}

const byKey = (key: Permission) => ({ permission: { connect: { key } } });

function toRoleResponse(
  role: Prisma.RoleGetPayload<{ include: typeof WITH_PERMISSIONS }>,
): RoleResponse {
  return { id: role.id, description: role.description, ...toGrant(role) };
}
