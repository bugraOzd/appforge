import { z } from 'zod';
import { idSchema } from '../common/id.dto.js';
import { displayNameSchema } from '../users/users.dto.js';
import { COMMON_PASSWORDS } from './common-passwords.js';

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 128;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254))
  .meta({ example: 'jane@example.com' });

/** The policy for new passwords: length and a common-password list, no composition rules. */
const newPassword = z
  .string()
  .min(PASSWORD_MIN)
  .max(PASSWORD_MAX)
  .refine((value) => !COMMON_PASSWORDS.has(value.toLowerCase()), 'This password is too common')
  .meta({ description: 'Common passwords are refused', example: 'correct horse battery' });

export const registerSchema = z.strictObject({
  email,
  password: newPassword,
  displayName: displayNameSchema,
});
export type RegisterDto = z.infer<typeof registerSchema>;

export const loginSchema = z.strictObject({
  email,
  // Only bounds the hashing work. The policy applies when a password is set, not when it is used.
  password: z.string().min(1).max(PASSWORD_MAX),
});
export type LoginDto = z.infer<typeof loginSchema>;

/** Resend-verification, forgot-password, and the address a login provider reports. */
export const emailSchema = z.strictObject({ email });
export type EmailDto = z.infer<typeof emailSchema>;

const token = z.string().min(1).max(100);

export const verifyEmailSchema = z.strictObject({ token });
export type VerifyEmailDto = z.infer<typeof verifyEmailSchema>;

export const resetPasswordSchema = z.strictObject({ token, password: newPassword });
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(PASSWORD_MAX),
  newPassword,
});
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;

export const messageResponseSchema = z.strictObject({ message: z.string() });
export type MessageResponse = z.infer<typeof messageResponseSchema>;

export const userResponseSchema = z.strictObject({
  id: idSchema,
  email: z.string(),
  displayName: z.string(),
  emailVerified: z.boolean(),
});
export type UserResponse = z.infer<typeof userResponseSchema>;

/** What the web app needs to decide which parts to show. It is no protection: the guards are. */
export const meResponseSchema = userResponseSchema.extend({
  hasPassword: z.boolean(),
  linkedProviders: z.array(z.string()).meta({
    description: 'Providers the account is linked to, also those that are turned off now',
  }),
  permissions: z.array(z.string()),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

export const providersResponseSchema = z.strictObject({
  providers: z.array(z.string()).meta({ description: 'The login providers that have keys' }),
});
export type ProvidersResponse = z.infer<typeof providersResponseSchema>;
