/** Auth endpoints — API_CONTRACTS.md §9.1. */
import { z } from 'zod';

export const SignInRequest = z.object({
  niatId: z.string().trim().min(1, 'Enter your NIAT ID.').max(64),
  password: z.string().min(1).max(200),
});
export type SignInRequest = z.infer<typeof SignInRequest>;

/** Password policy values pending Q-42. */
export const MIN_PASSWORD_LENGTH = 8;
export const ChangePasswordRequest = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(200),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequest>;
