/**
 * Pure normalization and masking helpers for password-recovery contacts (email & phone).
 * Lives in contracts so both server services and UI forms share the exact same validation rules.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Normalizes an optional email input; returns null when empty, or `{ error }` when invalid. */
export function parseRecoveryEmail(
  raw: string | null | undefined,
): { value: string | null } | { error: string } {
  if (raw === undefined || raw === null) return { value: null };
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return { value: null };
  if (trimmed.length > 254 || !EMAIL_RE.test(trimmed)) {
    return { error: 'Enter a valid email address.' };
  }
  return { value: trimmed };
}

/**
 * Normalizes an optional phone number into compact E.164 format.
 * - 10-digit Indian mobile numbers (starting with 6–9) become `+91XXXXXXXXXX`.
 * - Numbers prefixed with `0` + 10 digits or `91` + 10 digits also normalize to `+91XXXXXXXXXX`.
 * - International E.164 numbers (`+` followed by 8–15 digits) are accepted as-is.
 */
export function parseRecoveryPhone(
  raw: string | null | undefined,
): { value: string | null } | { error: string } {
  if (raw === undefined || raw === null) return { value: null };
  const trimmed = raw.trim();
  if (!trimmed) return { value: null };

  // Strip spaces, hyphens, parentheses, and dots.
  const compact = trimmed.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(compact)) {
    return { error: 'Enter a valid phone number (digits only, optional + country code).' };
  }

  if (compact.startsWith('+')) {
    const digits = compact.slice(1);
    if (digits.length < 8 || digits.length > 15) {
      return { error: 'Enter a valid phone number with country code (8–15 digits).' };
    }
    return { value: `+${digits}` };
  }

  // Local Indian formats: 10 digits (6-9...), 0 + 10 digits, or 91 + 10 digits.
  if (/^[6-9]\d{9}$/.test(compact)) return { value: `+91${compact}` };
  if (/^0[6-9]\d{9}$/.test(compact)) return { value: `+91${compact.slice(1)}` };
  if (/^91[6-9]\d{9}$/.test(compact)) return { value: `+${compact}` };

  if (compact.length >= 10 && compact.length <= 15) {
    return { value: `+${compact}` };
  }

  return { error: 'Enter a valid 10-digit mobile number or international number with +.' };
}

/** Masks an email for unauthenticated recovery screens, e.g. `priya@nxtwave.in` → `pr***@nxtwave.in`. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  if (local.length <= 2) return `${local[0] ?? '*'}***@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

/** Masks a normalized phone for unauthenticated recovery screens, e.g. `+919876543210` → `+91 ••••••3210`. */
export function maskPhone(phone: string): string {
  const last4 = phone.slice(-4);
  if (phone.startsWith('+91') && phone.length === 13) {
    return `+91 ••••••${last4}`;
  }
  if (phone.startsWith('+') && phone.length > 6) {
    const prefix = phone.slice(0, Math.min(3, phone.length - 4));
    return `${prefix} ••••••${last4}`;
  }
  return `••••••${last4}`;
}
