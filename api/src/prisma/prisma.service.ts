import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { PrismaClient } from '../generated/prisma/client.js';

/** Connects on the first query, so the liveness check works while the database is down. */
@Injectable()
export class PrismaService extends PrismaClient implements OnApplicationShutdown {
  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    super({
      adapter: new PrismaPg({ connectionString: config.DATABASE_URL }),
      // The default format prints query arguments, which would put emails and hashes in the logs.
      errorFormat: 'minimal',
    });
  }

  /** Runs after BackgroundTasks has finished its work, which may still need the database. */
  async onApplicationShutdown(): Promise<void> {
    await this.$disconnect();
  }
}
