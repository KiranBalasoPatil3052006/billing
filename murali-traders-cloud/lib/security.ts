import { z } from 'zod';
import { NextRequest } from 'next/server';

export function getClientIp(req: NextRequest): string {
  const forwardedFor = req.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const ips = forwardedFor.split(',');
    return ips[0].trim();
  }
  const realIp = req.headers.get('x-real-ip');
  if (realIp) return realIp.trim();
  return '127.0.0.1';
}

// Zod validation schemas for Desktop APIs
export const desktopActivateSchema = z.object({
  activationKey: z.string().min(5),
  deviceFingerprint: z.string().min(5),
  deviceName: z.string().min(1),
  osName: z.string().optional().default('Windows'),
  osVersion: z.string().optional().default('10/11'),
  appVersion: z.string().optional().default('1.0.0'),
});

export const desktopValidateSchema = z.object({
  licenseKey: z.string().min(5),
  deviceFingerprint: z.string().min(5),
  appVersion: z.string().optional().default('1.0.0'),
});

export const desktopHeartbeatSchema = z.object({
  licenseKey: z.string().min(5),
  deviceFingerprint: z.string().min(5),
  appVersion: z.string().optional().default('1.0.0'),
});

export const desktopDeactivateSchema = z.object({
  licenseKey: z.string().min(5),
  deviceFingerprint: z.string().min(5),
});

export const desktopTrialSchema = z.object({
  deviceFingerprint: z.string().min(5),
  deviceName: z.string().min(1),
  osName: z.string().optional().default('Windows'),
  osVersion: z.string().optional().default('10/11'),
  appVersion: z.string().optional().default('1.0.0'),
  customerName: z.string().optional().default('Trial User'),
  companyName: z.string().optional().default('Trial Enterprise'),
  email: z.string().email().optional().default('trial@muralitraders.com'),
  phone: z.string().optional().default('9999999999'),
});

// Admin validation schemas
export const adminLoginSchema = z.object({
  usernameOrEmail: z.string().min(1),
  password: z.string().min(1),
});

export const createSoftwareUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(5),
  companyName: z.string().min(2),
  address: z.string().optional(),
  notes: z.string().optional(),
});

export const createLicenseSchema = z.object({
  userId: z.string().uuid(),
  licenseType: z.enum(['TRIAL', 'SUBSCRIPTION', 'LIFETIME']),
  planType: z.enum(['TRIAL', 'MONTHLY', 'QUARTERLY', 'YEARLY', 'LIFETIME']),
  maxDevices: z.number().int().min(1).default(1),
  customExpiryDays: z.number().int().optional(),
});
