import { describe, it, expect } from 'vitest';
import { isAuthorizedRole } from '../lib/auth';
import { generateLicenseKey, isValidLicenseKeyFormat, calculateExpiryDate } from '../lib/license';

describe('Phase 16F — Cloud Remote Admin Synchronization & Security', () => {
  it('should enforce role-based authorization correctly', () => {
    expect(isAuthorizedRole('SUPER_ADMIN', ['ADMIN'])).toBe(true);
    expect(isAuthorizedRole('ADMIN', ['ADMIN', 'SUPER_ADMIN'])).toBe(true);
    expect(isAuthorizedRole('SUPPORT', ['ADMIN', 'SUPER_ADMIN'])).toBe(false);
    expect(isAuthorizedRole(undefined, ['ADMIN'])).toBe(false);
  });

  it('should format and validate remote license keys in MT-XXXX-XXXX-XXXX-XXXX format', () => {
    const key = generateLicenseKey();
    expect(key).toMatch(/^MT-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(isValidLicenseKeyFormat(key)).toBe(true);
  });

  it('should calculate subscription expiration dates accurately', () => {
    const start = new Date('2026-09-10T00:00:00Z');

    const trialExp = calculateExpiryDate('TRIAL', start);
    expect(Math.round((trialExp.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))).toBe(10);

    const monthlyExp = calculateExpiryDate('MONTHLY', start);
    expect(Math.round((monthlyExp.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))).toBe(30);

    const yearlyExp = calculateExpiryDate('YEARLY', start);
    expect(Math.round((yearlyExp.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))).toBe(365);
  });
});
