/** Auth & password recovery endpoints — API_CONTRACTS.md §9.1. */
import { z } from 'zod';

export const SignInRequest = z.object({
  niatId: z.string().trim().min(1, 'Enter your NIAT ID.').max(64),
  password: z.string().min(1).max(200),
});
export type SignInRequest = z.infer<typeof SignInRequest>;

export const OTP_CHANNELS = ['EMAIL', 'PHONE'] as const;
export type OtpChannel = (typeof OTP_CHANNELS)[number];

/** Password policy values pending Q-42. */
export const MIN_PASSWORD_LENGTH = 8;

export const ChangePasswordRequest = z.object({
  /** Required for normal password changes; omitted when finishing an OTP-verified sign-in. */
  currentPassword: z.string().max(200).optional(),
  newPassword: z.string().min(MIN_PASSWORD_LENGTH).max(200),
  /** Optional recovery contact details saved atomically on first sign-in setup. */
  email: z.string().max(254).nullable().optional(),
  phone: z.string().max(32).nullable().optional(),
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequest>;

export const SkipPasswordChangeRequest = z.object({
  email: z.string().max(254).nullable().optional(),
  phone: z.string().max(32).nullable().optional(),
});
export type SkipPasswordChangeRequest = z.infer<typeof SkipPasswordChangeRequest>;

export const UpdateRecoveryContactRequest = z.object({
  email: z.string().max(254).nullable().optional(),
  phone: z.string().max(32).nullable().optional(),
});
export type UpdateRecoveryContactRequest = z.infer<typeof UpdateRecoveryContactRequest>;

export const RecoveryLookupRequest = z.object({
  niatId: z.string().trim().min(1, 'Enter your NIAT ID.').max(64),
});
export type RecoveryLookupRequest = z.infer<typeof RecoveryLookupRequest>;

export const RequestOtpRequest = z.object({
  niatId: z.string().trim().min(1, 'Enter your NIAT ID.').max(64),
  channel: z.enum(OTP_CHANNELS),
});
export type RequestOtpRequest = z.infer<typeof RequestOtpRequest>;

export const VerifyOtpRequest = z.object({
  niatId: z.string().trim().min(1, 'Enter your NIAT ID.').max(64),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit one-time code.'),
});
export type VerifyOtpRequest = z.infer<typeof VerifyOtpRequest>;

export interface RecoveryChannelOption {
  channel: OtpChannel;
  masked: string;
}

export interface RecoveryLookupResponse {
  channels: RecoveryChannelOption[];
}

export interface RequestOtpResponse {
  channel: OtpChannel;
  masked: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  /** Shown ONLY in non-production dev mode when no live Email/SMS provider is configured. */
  devCode?: string;
}
