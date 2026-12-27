import { Controller, Get, HttpStatus, Query } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { type Page, type PageQuery, pageQuerySchema, pageSchema } from '../common/page.dto.js';
import { validated } from '../common/zod-validation.pipe.js';
import { Answer } from '../docs/answer.decorator.js';
import { RequirePermissions } from '../roles/roles.decorators.js';
import { type AuditEntryResponse, auditEntryResponseSchema } from './audit.dto.js';
import { AuditService } from './audit.service.js';

@Controller('audit')
@RequirePermissions('audit:read')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @ApiOperation({ summary: 'List the audit log, newest first' })
  @Answer(HttpStatus.OK, 'One page of audit rows', pageSchema(auditEntryResponseSchema))
  list(@Query(validated(pageQuerySchema)) query: PageQuery): Promise<Page<AuditEntryResponse>> {
    return this.audit.list(query);
  }
}
