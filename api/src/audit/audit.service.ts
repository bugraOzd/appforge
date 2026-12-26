import { Injectable } from '@nestjs/common';
import type { ClientInfo } from '../common/client-info.js';
import { type Page, type PageQuery, toRange } from '../common/page.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuditEntryResponse } from './audit.dto.js';

export type AuditEvent =
  | 'login_success'
  | 'login_failure'
  | 'logout'
  | 'access_denied'
  | 'refresh_token_reuse'
  | 'email_verified'
  | 'password_reset'
  | 'password_change'
  | 'password_change_failure'
  | 'password_removed'
  | 'oauth_linked'
  | 'oauth_unlinked'
  | 'role_created'
  | 'role_permissions_changed'
  | 'user_roles_changed'
  | 'user_activated'
  | 'user_deactivated';

export interface AuditEntry {
  event: AuditEvent;
  client: ClientInfo;
  /** Who did it. Whom it was done to, if someone else, goes into the metadata. */
  userId?: string;
  /** Must not contain secrets, tokens or full emails. */
  metadata?: Record<string, string | string[]>;
}

/** The part of the Prisma client this service needs, so a transaction can be passed in. */
type AuditWriter = Pick<PrismaService, 'auditLog'>;

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, writer: AuditWriter = this.prisma): Promise<void> {
    const { event, client, userId, metadata } = entry;
    await writer.auditLog.create({ data: { event, userId, metadata, ...client } });
  }

  async list(query: PageQuery): Promise<Page<AuditEntryResponse>> {
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        ...toRange(query),
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      this.prisma.auditLog.count(),
    ]);
    const items = rows.map(({ createdAt, ...row }) => ({
      ...row,
      createdAt: createdAt.toISOString(),
    }));
    return { items, total };
  }
}
