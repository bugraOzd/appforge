import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { AccessService } from './access.service.js';
import { RolesController } from './roles.controller.js';
import { RolesService } from './roles.service.js';
import { SeedService } from './seed.service.js';

@Module({
  imports: [AuditModule],
  controllers: [RolesController],
  providers: [AccessService, RolesService, SeedService],
  exports: [AccessService],
})
export class RolesModule {}
