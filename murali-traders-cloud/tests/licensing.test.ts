import { describe, it, expect } from 'vitest';
import { generateLicenseKey, isValidLicenseKeyFormat, calculateExpiryDate } from '../lib/license';
import { isDeviceOnline, computeDeviceStatus } from '../lib/device';
import { getSubscriptionStatus } from '../lib/subscription';
import { hashPassword, comparePasswords } from '../lib/auth';

describe('License Key System', () => {
  it('should generate cryptographically secure license key in MT-XXXX-XXXX-XXXX-XXXX format', () => {
    const key = generateLicenseKey();
    expect(key).toMatch(/^MT-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/);
    expect(isValidLicenseKeyFormat(key)).toBe(true);
  });

  it('should reject invalid license key formats', () => {
    expect(isValidLicenseKeyFormat('INVALID-KEY')).toBe(false);
    expect(isValidLicenseKeyFormat('MT-1234-5678-9012-3456')).toBe(false); // Contains invalid char 0, 1
  });

  it('should calculate correct 10-day trial expiry date', () => {
    const start = new Date('2026-09-01T10:00:00Z');
    const expiry = calculateExpiryDate('TRIAL', start);
    const diffDays = Math.round((expiry.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(10);
  });

  it('should calculate correct yearly expiry date', () => {
    const start = new Date('2026-09-01T10:00:00Z');
    const expiry = calculateExpiryDate('YEARLY', start);
    const diffDays = Math.round((expiry.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    expect(diffDays).toBe(365);
  });
});

describe('Device Telemetry & Dynamic Online Calculation', () => {
  it('should mark device ONLINE if last seen within 30 minutes', () => {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    expect(isDeviceOnline(tenMinutesAgo, 'OK')).toBe(true);
    expect(computeDeviceStatus(tenMinutesAgo, 'OK')).toBe('ONLINE');
  });

  it('should mark device OFFLINE if last seen older than 30 minutes', () => {
    const fortyMinutesAgo = new Date(Date.now() - 40 * 60 * 1000);
    expect(isDeviceOnline(fortyMinutesAgo, 'OK')).toBe(false);
    expect(computeDeviceStatus(fortyMinutesAgo, 'OK')).toBe('OFFLINE');
  });

  it('should respect BLOCKED device status regardless of timestamp', () => {
    const justNow = new Date();
    expect(isDeviceOnline(justNow, 'BLOCKED')).toBe(false);
    expect(computeDeviceStatus(justNow, 'BLOCKED')).toBe('BLOCKED');
  });
});

describe('Subscription Status Calculation', () => {
  it('should detect active subscription', () => {
    const futureDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000);
    const res = getSubscriptionStatus(futureDate, 'ACTIVE');
    expect(res.isExpired).toBe(false);
    expect(res.remainingDays).toBeGreaterThan(0);
  });

  it('should detect expired subscription', () => {
    const pastDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const res = getSubscriptionStatus(pastDate, 'ACTIVE');
    expect(res.isExpired).toBe(true);
    expect(res.remainingDays).toBe(0);
    expect(res.statusLabel).toBe('EXPIRED');
  });
});

describe('Security & Admin Authentication', () => {
  it('should hash and compare passwords correctly', async () => {
    const password = 'SuperSecretAdminPassword!2026';
    const hash = await hashPassword(password);
    expect(hash).not.toBe(password);
    expect(await comparePasswords(password, hash)).toBe(true);
    expect(await comparePasswords('WrongPassword', hash)).toBe(false);
  });
});
