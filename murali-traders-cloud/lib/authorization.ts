import { db } from './db';
import { licenses, softwareUsers, devices, subscriptions } from '@/db/schema';
import { eq, desc } from 'drizzle-orm';

export interface AuthorizationState {
  userStatus: string;
  licenseStatus: string;
  subscriptionStatus: string;
  deviceStatus: string;
  plan: string;
  expiresAt: string | null;
  accessState: string;
  forceLimitedAccess: boolean;
  reason: string | null;
}

export async function computeUnifiedAuthorization(
  licenseKey: string,
  deviceFingerprint: string
): Promise<AuthorizationState | null> {
  const now = new Date();

  // 1. Fetch license
  const licRecords = await db
    .select()
    .from(licenses)
    .where(eq(licenses.licenseKey, licenseKey.trim().toUpperCase()))
    .limit(1);

  if (licRecords.length === 0) return null;
  const license = licRecords[0];

  // 2. Fetch software user
  const userRecords = await db
    .select()
    .from(softwareUsers)
    .where(eq(softwareUsers.id, license.userId))
    .limit(1);

  const user = userRecords.length > 0 ? userRecords[0] : null;

  // 3. Fetch most recent subscription (ordered by creation date)
  const subRecords = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, license.userId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const sub = subRecords.length > 0 ? subRecords[0] : null;

  // 4. Fetch device
  const devRecords = await db
    .select()
    .from(devices)
    .where(eq(devices.deviceFingerprint, deviceFingerprint))
    .limit(1);

  const dev = devRecords.length > 0 ? devRecords[0] : null;

  const userStatus = user ? user.status : 'ACTIVE';
  const licenseStatus = license.status;
  const subscriptionStatus = sub ? sub.status : 'ACTIVE';
  const deviceStatus = dev ? dev.status : 'OFFLINE';
  const plan = sub ? sub.planType : license.licenseType || 'YEARLY';
  const expiresAt = license.expiresAt ? license.expiresAt.toISOString() : sub?.expiresAt ? sub.expiresAt.toISOString() : null;

  let accessState = 'ACTIVE';
  let forceLimitedAccess = false;
  let reason: string | null = null;

  // Priority order: user block > device block > license block > subscription block > expiry > trial

  if (userStatus === 'SUSPENDED') {
    accessState = 'SUSPENDED';
    forceLimitedAccess = true;
    reason = 'Account has been suspended by administrator.';
  } else if (userStatus === 'DEACTIVATED') {
    accessState = 'DEACTIVATED';
    forceLimitedAccess = true;
    reason = 'Account has been deactivated.';
  } else if (deviceStatus === 'BLOCKED') {
    accessState = 'BLOCKED';
    forceLimitedAccess = true;
    reason = 'Device has been blocked by administrator.';
  } else if (deviceStatus === 'DEACTIVATED') {
    accessState = 'DEACTIVATED';
    forceLimitedAccess = true;
    reason = 'Device has been deactivated.';
  } else if (licenseStatus === 'REVOKED' || licenseStatus === 'SUSPENDED' || licenseStatus === 'BLOCKED') {
    accessState = 'BLOCKED';
    forceLimitedAccess = true;
    reason = `License status is ${licenseStatus}. Access restricted.`;
  } else if (subscriptionStatus === 'CANCELED' || subscriptionStatus === 'CANCELLED') {
    accessState = 'CANCELED';
    forceLimitedAccess = true;
    reason = 'Subscription has been canceled. Please renew to continue.';
  } else if (subscriptionStatus === 'PAST_DUE') {
    accessState = 'PAST_DUE';
    forceLimitedAccess = true;
    reason = 'Subscription payment is past due. Please update payment to restore full access.';
  } else if (
    licenseStatus === 'EXPIRED' ||
    subscriptionStatus === 'EXPIRED' ||
    (license.expiresAt && license.expiresAt < now)
  ) {
    accessState = 'EXPIRED';
    forceLimitedAccess = true;
    reason = 'Subscription or license has expired.';
  } else if (plan === 'TRIAL' || license.licenseType === 'TRIAL') {
    accessState = 'TRIAL_ACTIVE';
    forceLimitedAccess = false;
    reason = null;
  }

  return {
    userStatus,
    licenseStatus,
    subscriptionStatus,
    deviceStatus,
    plan,
    expiresAt,
    accessState,
    forceLimitedAccess,
    reason,
  };
}
