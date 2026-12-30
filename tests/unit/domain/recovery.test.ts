import { describe, expect, it } from 'vitest';
import {
  maskEmail,
  maskPhone,
  parseRecoveryEmail,
  parseRecoveryPhone,
} from '@/contracts/auth/recovery';

describe('recovery contact normalization and masking', () => {
  it('normalizes valid emails and rejects malformed ones', () => {
    expect(parseRecoveryEmail('  Priya.Sharma@NxtWave.IN ')).toEqual({
      value: 'priya.sharma@nxtwave.in',
    });
    expect(parseRecoveryEmail('   ')).toEqual({ value: null });
    expect(parseRecoveryEmail(null)).toEqual({ value: null });
    expect('error' in parseRecoveryEmail('not-an-email')).toBe(true);
  });

  it('normalizes Indian mobile and E.164 phone numbers', () => {
    expect(parseRecoveryPhone('9876543210')).toEqual({ value: '+919876543210' });
    expect(parseRecoveryPhone('098765-43210')).toEqual({ value: '+919876543210' });
    expect(parseRecoveryPhone('91 98765 43210')).toEqual({ value: '+919876543210' });
    expect(parseRecoveryPhone('+91 (98765) 43210')).toEqual({ value: '+919876543210' });
    expect(parseRecoveryPhone('+1 415 555 0199')).toEqual({ value: '+14155550199' });
    expect(parseRecoveryPhone('')).toEqual({ value: null });
    expect('error' in parseRecoveryPhone('12345')).toBe(true);
    expect('error' in parseRecoveryPhone('abc9876543210')).toBe(true);
  });

  it('masks email addresses and phone numbers cleanly', () => {
    expect(maskEmail('priya@nxtwave.in')).toBe('pr***@nxtwave.in');
    expect(maskEmail('a@b.co')).toBe('a***@b.co');
    expect(maskPhone('+919876543210')).toBe('+91 ••••••3210');
    expect(maskPhone('+14155550199')).toBe('+14 ••••••0199');
  });
});
