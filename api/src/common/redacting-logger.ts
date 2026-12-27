import { inspect } from 'node:util';
import { ConsoleLogger, type LogLevel } from '@nestjs/common';
import { redact } from './redact.js';

/**
 * The logger of the application. Errors and objects are turned into text first, then masked.
 * Covers the default text format only: the `json` option would bypass the methods below.
 */
export class RedactingLogger extends ConsoleLogger {
  protected override stringifyMessage(message: unknown, logLevel: LogLevel): string {
    const resolved = this.resolveMessage(message);
    const text =
      typeof resolved === 'string'
        ? resolved
        : inspect(resolved, { ...this.inspectOptions, colors: false });
    return super.stringifyMessage(redact(text), logLevel);
  }

  protected override stringifyParams(params: Record<string, unknown>): string {
    return redact(inspect(params, { ...this.inspectOptions, colors: false }));
  }

  protected override printStackTrace(stack: string): void {
    super.printStackTrace(stack && redact(stack));
  }
}
