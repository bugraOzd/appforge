import { BadRequestException, type PipeTransform } from '@nestjs/common';
import type { z } from 'zod';

/** Validates with a schema. Applied with `validated()`, see below. */
export class ZodValidationPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: z.ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value);
    if (result.success) return result.data;
    // Zod messages name the field and the rule, not the submitted value.
    const message = result.error.issues.map((issue) =>
      issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message,
    );
    throw new BadRequestException(message);
  }
}

/**
 * For `@Body()`, `@Query()` and `@Param()`: validates the value, and shows the same schema in the
 * API docs. Use it with `z.strictObject`, which rejects unknown fields.
 */
export const validated = <T>(schema: z.ZodType<T>) => ({
  schema,
  pipes: [new ZodValidationPipe(schema)],
});
