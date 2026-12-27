import { Inject, Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import type { ClientInfo } from '../common/client-info.js';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import type { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { lockAccess, USABLE_ADMIN } from './access.service.js';
import { ADMIN_ROLE, DEFAULT_ROLE, PERMISSIONS } from './permissions.js';

const NO_CLIENT: ClientInfo = { ip: null, userAgent: null };

/** Fills in what the application needs to have in the database. Safe to run again at any time. */
@Injectable()
export class SeedService {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async run(): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockAccess(tx);
      const adminRoleId = await this.seedRoles(tx);
      await this.seedAdmin(tx, adminRoleId);
    });
  }

  /** Adds what is missing. Other roles, and the permissions of the default role, stay as they are. */
  private async seedRoles(tx: Prisma.TransactionClient): Promise<string> {
    await tx.permission.createMany({
      data: PERMISSIONS.map((key) => ({ key })),
      skipDuplicates: true,
    });
    await tx.role.createMany({
      data: [
        { name: ADMIN_ROLE, description: 'Has every permission' },
        { name: DEFAULT_ROLE, description: 'Every user has this role' },
      ],
      skipDuplicates: true,
    });
    const { id: roleId } = await tx.role.findUniqueOrThrow({ where: { name: ADMIN_ROLE } });
    const permissions = await tx.permission.findMany({ select: { id: true } });
    await tx.rolePermission.createMany({
      data: permissions.map(({ id }) => ({ roleId, permissionId: id })),
      skipDuplicates: true,
    });
    return roleId;
  }

  /**
   * Creates the first admin without a password. The owner of the address sets one through the
   * password reset, so no password has to be configured. Does nothing once an admin can log in,
   * so a setting that was left in place cannot bring a removed admin back.
   */
  private async seedAdmin(tx: Prisma.TransactionClient, roleId: string): Promise<void> {
    const email = this.config.SEED_ADMIN_EMAIL;
    if (!email || (await tx.user.count({ where: USABLE_ADMIN })) > 0) return;

    const user = await tx.user.findUnique({ where: { email }, include: { roles: true } });
    if (user?.roles.some((role) => role.roleId === roleId)) return;
    if (user && !(user.isActive && user.emailVerifiedAt)) {
      // Someone else may have registered the address and chosen the password.
      this.logger.warn(
        'No admin was created: the account of SEED_ADMIN_EMAIL is inactive or its email is not ' +
          'verified. Reset its password, which verifies the email, then run the seed again.',
      );
      return;
    }

    // An earlier address that nobody has claimed, for example one with a typo.
    await tx.userRole.deleteMany({ where: { roleId, user: { emailVerifiedAt: null } } });
    const { id: userId } =
      user ?? (await tx.user.create({ data: { email, displayName: 'Admin' } }));
    await tx.userRole.create({ data: { userId, roleId } });
    await this.audit.record(
      {
        event: 'user_roles_changed',
        client: NO_CLIENT,
        metadata: { source: 'seed', targetUserId: userId, added: [ADMIN_ROLE], removed: [] },
      },
      tx,
    );
    this.logger.log(
      user
        ? 'The account of SEED_ADMIN_EMAIL is now an admin.'
        : 'Created an admin for SEED_ADMIN_EMAIL. Use "forgot password" to set its password.',
    );
  }
}
