import type { TestProject } from 'vitest/node';
import { createDatabase } from './support/database.js';

/** Matches the `postgres-test` service in compose.yaml and the service in CI. */
const DEFAULT_SERVER = 'postgresql://test:test@127.0.0.1:5433/postgres';

declare module 'vitest' {
  interface ProvidedContext {
    databaseUrl: string;
    /** For test files that need a state of their own, for example a database without an admin. */
    isolatedDatabaseUrls: { seed: string; lastAdmin: string };
  }
}

/** Creates the databases of this run and drops them at the end. */
export default function setup(project: TestProject): () => Promise<void> {
  const server = process.env.TEST_DATABASE_URL ?? DEFAULT_SERVER;
  const create = () => createDatabase(server, process.env);
  const shared = create();
  const seed = create();
  const lastAdmin = create();
  project.provide('databaseUrl', shared.url);
  project.provide('isolatedDatabaseUrls', { seed: seed.url, lastAdmin: lastAdmin.url });

  return async () => {
    for (const database of [shared, seed, lastAdmin]) await database.drop();
  };
}
