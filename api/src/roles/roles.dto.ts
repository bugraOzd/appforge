import { z } from 'zod';
import { idSchema } from '../common/id.dto.js';
import { PERMISSIONS } from './permissions.js';

const permissions = z
  .array(z.enum(PERMISSIONS))
  .max(PERMISSIONS.length)
  .transform((keys) => [...new Set(keys)]);

export const createRoleSchema = z.strictObject({
  name: z
    .string()
    .max(50)
    .regex(/^[a-z][a-z0-9_-]*$/, 'must be lowercase letters, digits, "-" or "_"'),
  description: z.string().trim().min(1).max(200).optional(),
  permissions: permissions.default([]),
});
export type CreateRoleDto = z.infer<typeof createRoleSchema>;

export const setPermissionsSchema = z.strictObject({ permissions });
export type SetPermissionsDto = z.infer<typeof setPermissionsSchema>;

export const roleResponseSchema = z.strictObject({
  id: idSchema,
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.array(z.string()).readonly(),
});
export type RoleResponse = z.infer<typeof roleResponseSchema>;
