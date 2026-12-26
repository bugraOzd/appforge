import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { SessionsModule } from '../auth/sessions.module.js';
import { RolesModule } from '../roles/roles.module.js';
import { UserAdminService } from './user-admin.service.js';
import { UsersController } from './users.controller.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [AuditModule, RolesModule, SessionsModule],
  controllers: [UsersController],
  providers: [UsersService, UserAdminService],
  exports: [UsersService],
})
export class UsersModule {}
