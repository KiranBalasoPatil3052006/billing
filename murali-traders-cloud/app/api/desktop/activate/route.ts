import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { softwareUsers, subscriptions, licenses, devices, activations } from '@/db/schema';
import { desktopActivateSchema, getClientIp } from '@/lib/security';
import { eq, and } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';
import { computeUnifiedAuthorization } from '@/lib/authorization';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(`activate_${clientIp}`, 20, 60000);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: 'RATE_LIMIT_EXCEEDED', message: 'Too many activation attempts. Please try again later.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = desktopActivateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST', details: parsed.error.format() }, { status: 400 });
    }

    const { activationKey, deviceFingerprint, deviceName, osName, osVersion, appVersion } = parsed.data;

    // 1. Fetch license
    const licenseRecords = await db.select().from(licenses).where(eq(licenses.licenseKey, activationKey.trim().toUpperCase())).limit(1);

    if (licenseRecords.length === 0) {
      return NextResponse.json({ success: false, error: 'INVALID_LICENSE_KEY', message: 'License key not found.' }, { status: 404 });
    }

    const license = licenseRecords[0];

    // 2. Check License Status
    if (license.status === 'REVOKED' || license.status === 'SUSPENDED') {
      return NextResponse.json({ success: false, error: 'LICENSE_REVOKED', message: `License is ${license.status.toLowerCase()}.` }, { status: 403 });
    }

    // 3. Check User Status
    const userRecords = await db.select().from(softwareUsers).where(eq(softwareUsers.id, license.userId)).limit(1);
    if (userRecords.length === 0 || userRecords[0].status !== 'ACTIVE') {
      const status = userRecords[0]?.status || 'INACTIVE';
      return NextResponse.json({ success: false, error: 'USER_SUSPENDED', message: `Customer account is ${status.toLowerCase()}.` }, { status: 403 });
    }

    // 4. Check Expiry
    const now = new Date();
    if (license.expiresAt && license.expiresAt < now) {
      await db.update(licenses).set({ status: 'EXPIRED' }).where(eq(licenses.id, license.id));
      return NextResponse.json({ success: false, error: 'LICENSE_EXPIRED', message: 'License has expired.' }, { status: 403 });
    }

    // 5. Check if device already activated under this license
    const existingDevices = await db.select().from(devices).where(eq(devices.deviceFingerprint, deviceFingerprint)).limit(1);

    let deviceId = '';

    if (existingDevices.length > 0) {
      const dev = existingDevices[0];
      if (dev.status === 'BLOCKED') {
        return NextResponse.json({ success: false, error: 'DEVICE_BLOCKED', message: 'Device fingerprint has been blocked by administrator.' }, { status: 403 });
      }

      deviceId = dev.id;
      // Update device info
      await db.update(devices).set({
        licenseId: license.id,
        deviceName,
        osName,
        osVersion,
        appVersion,
        ipAddress: clientIp,
        status: 'ONLINE',
        lastSeenAt: now,
        updatedAt: now,
      }).where(eq(devices.id, dev.id));

    } else {
      // New Device — check device limit
      if (license.activatedDevices >= license.maxDevices) {
        return NextResponse.json({
          success: false,
          error: 'DEVICE_LIMIT_REACHED',
          message: `Maximum allowed devices (${license.maxDevices}) already activated for this license key.`,
        }, { status: 403 });
      }

      // Register new device
      const [newDev] = await db.insert(devices).values({
        userId: license.userId,
        licenseId: license.id,
        deviceFingerprint,
        deviceName,
        osName,
        osVersion,
        appVersion,
        ipAddress: clientIp,
        status: 'ONLINE',
        firstSeenAt: now,
        lastSeenAt: now,
      }).returning();

      deviceId = newDev.id;

      // Update activated count on license
      await db.update(licenses).set({
        activatedDevices: license.activatedDevices + 1,
        lastValidatedAt: now,
        updatedAt: now,
      }).where(eq(licenses.id, license.id));
    }

    // Record activation entry
    await db.insert(activations).values({
      userId: license.userId,
      licenseId: license.id,
      deviceId,
      activationKeyUsed: activationKey,
      activatedAt: now,
      status: 'ACTIVE',
      ipAddress: clientIp,
    });

    // Update lastValidatedAt on license
    await db.update(licenses).set({ lastValidatedAt: now }).where(eq(licenses.id, license.id));

    // Audit log
    await logAuditAction({
      action: 'LICENSE_ACTIVATED',
      entityType: 'LICENSE',
      entityId: license.id,
      description: `License activated on device ${deviceName} (${clientIp})`,
      ipAddress: clientIp,
    });

    // Compute authorization state
    const authState = await computeUnifiedAuthorization(activationKey, deviceFingerprint);

    return NextResponse.json({
      success: true,
      status: 'ACTIVE',
      licenseType: license.licenseType,
      expiresAt: license.expiresAt,
      deviceId,
      userId: license.userId,
      heartbeatIntervalMinutes: 15,
      serverTime: now.toISOString(),
      authorization: authState,
    });

  } catch (error: any) {
    console.error('Activate endpoint error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
