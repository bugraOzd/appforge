import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, parseConfig } from './config.js';

/** The only place that reads process.env (enforced by ESLint). Inject APP_CONFIG elsewhere. */
@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: () => parseConfig(process.env) }],
  exports: [APP_CONFIG],
})
export class ConfigModule {}
