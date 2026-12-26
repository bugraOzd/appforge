import type { LoggerService } from '@nestjs/common';

/** Collects everything the application logs. */
export class LogCollector implements LoggerService {
  readonly lines: string[] = [];

  private readonly add = (...parts: unknown[]) => {
    this.lines.push(
      parts.map((part) => (part instanceof Error ? part.stack : String(part))).join(' '),
    );
  };

  log = this.add;
  error = this.add;
  warn = this.add;
  debug = this.add;
  verbose = this.add;
}
