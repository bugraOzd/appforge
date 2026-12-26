import { z } from 'zod';
import { idSchema } from '../common/id.dto.js';

export const auditEntryResponseSchema = z.strictObject({
  id: idSchema,
  userId: idSchema.nullable().meta({ description: 'Who did it, if known' }),
  event: z.string().meta({ example: 'login_success' }),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  metadata: z.unknown().meta({ description: 'Details that depend on the event, or null' }),
  createdAt: z.iso.datetime(),
});
export type AuditEntryResponse = z.infer<typeof auditEntryResponseSchema>;
