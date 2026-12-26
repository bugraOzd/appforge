import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { RefreshTokenService } from './refresh-token.service.js';

/** Apart from AuthModule, because the users module ends sessions and AuthModule imports it. */
@Module({
  imports: [AuditModule],
  providers: [RefreshTokenService],
  exports: [RefreshTokenService],
})
export class SessionsModule {}
