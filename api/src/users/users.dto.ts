import { z } from 'zod';
import { idSchema } from '../common/id.dto.js';

export const DISPLAY_NAME_MAX = 100;
export const displayNameSchema = z.string().trim().min(1).max(DISPLAY_NAME_MAX);

export const updateUserSchema = z
  .strictObject({ displayName: displayNameSchema.optional(), isActive: z.boolean().optional() })
  .refine((body) => Object.keys(body).length > 0, 'must change at least one field');
export type UpdateUserDto = z.infer<typeof updateUserSchema>;

export const setRolesSchema = z.strictObject({
  roleIds: z
    .array(idSchema)
    .max(100)
    .transform((ids) => [...new Set(ids)]),
});
export type SetRolesDto = z.infer<typeof setRolesSchema>;

export const userDetailsResponseSchema = z.strictObject({
  id: idSchema,
  email: z.string(),
  displayName: z.string(),
  emailVerified: z.boolean(),
  isActive: z.boolean(),
  createdAt: z.iso.datetime(),
  roles: z.array(z.strictObject({ id: idSchema, name: z.string() })).meta({
    description: 'Assigned roles, without the default role that every user has',
  }),
});
export type UserDetailsResponse = z.infer<typeof userDetailsResponseSchema>;
