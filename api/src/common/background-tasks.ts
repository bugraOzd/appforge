import { type BeforeApplicationShutdown, Injectable, Logger } from '@nestjs/common';
import { errorCode } from './error-code.js';

/**
 * Runs work that a response must not wait for, because its duration would tell whether an
 * account exists. Tasks live in this process only: a crash loses the ones that are running.
 */
@Injectable()
export class BackgroundTasks implements BeforeApplicationShutdown {
  private readonly logger = new Logger(BackgroundTasks.name);
  private readonly running = new Set<Promise<void>>();

  run(name: string, task: () => Promise<void>): void {
    const running = task()
      .catch((error: unknown) => {
        // Only the code: messages of mail and database errors can contain addresses.
        this.logger.error(`Task "${name}" failed (${errorCode(error)})`);
      })
      .finally(() => this.running.delete(running));
    this.running.add(running);
  }

  /** Resolves when no task is running. */
  async drain(): Promise<void> {
    while (this.running.size > 0) await Promise.all(this.running);
  }

  beforeApplicationShutdown(): Promise<void> {
    return this.drain();
  }
}
