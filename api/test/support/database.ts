import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../../src/generated/prisma/client.js';

const API_DIR = fileURLToPath(new URL('../..', import.meta.url));

export interface TestDatabase {
  url: string;
  drop: () => Promise<void>;
}

/** Creates a new, migrated database. Existing databases on the server are never changed. */
export function createDatabase(
  server: string,
  env: Record<string, string | undefined>,
): TestDatabase {
  const name = `app_e2e_${randomBytes(6).toString('hex')}`;
  const url = new URL(server);
  url.pathname = name;

  // `migrate deploy` creates the database when it does not exist.
  execFileSync(
    fileURLToPath(new URL('../../../node_modules/.bin/prisma', import.meta.url)),
    ['migrate', 'deploy'],
    {
      cwd: API_DIR,
      env: { ...env, DATABASE_URL: url.href },
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );

  return {
    url: url.href,
    drop: async () => {
      const admin = new PrismaClient({ adapter: new PrismaPg({ connectionString: server }) });
      await admin.$executeRawUnsafe(`DROP DATABASE "${name}" WITH (FORCE)`);
      await admin.$disconnect();
    },
  };
}
