import { z } from 'zod';

export const providerSchema = z
  .string()
  .regex(/^[a-z0-9-]{1,50}$/)
  .meta({ description: 'A name from `GET /api/auth/providers`' });

/** Nothing can be passed along, in particular no address to return to after the login. */
export const startQuerySchema = z.strictObject({});

/**
 * The exception to rejecting unknown fields: providers add parameters of their own, such as
 * `scope` or `iss`. They are dropped.
 */
export const callbackQuerySchema = z
  .object({
    code: z.string().min(1).max(2048).optional(),
    state: z.string().max(200).optional(),
    error: z.string().min(1).max(200).optional(),
  })
  .refine(({ code, error }) => code ?? error, 'code or error is required');
export type CallbackQuery = z.infer<typeof callbackQuerySchema>;
