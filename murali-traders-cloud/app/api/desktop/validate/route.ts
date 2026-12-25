import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { licenses, softwareUsers, devices } from '@/db/schema';
import { desktopValidateSchema, getClientIp } from '@/lib/security';
import { computeUnifiedAuthorization } from '@/lib/authorization';
import { checkRateLimit } from '@/lib/rate-limit';
import { eq } from 'drizzle-orm';

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(`validate_${clientIp}`, 60, 60000);
    if (!rate.allowed) {
      return NextResponse.json({ valid: false, status: 'RATE_LIMIT_EXCEEDED', reason: 'Too many validation requests. Please try again later.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = desktopValidateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ valid: false, status: 'INVALID_REQUEST', reason: 'Invalid parameters.' }, { status: 400 });
    }

    const { licenseKey, deviceFingerprint, appVersion } = parsed.data;
    const now = new Date();

    const authState = await computeUnifiedAuthorization(licenseKey, deviceFingerprint);

    // 1. Find License
    const licenseRecords = await db.select().from(licenses).where(eq(licenses.licenseKey, licenseKey.trim().toUpperCase())).limit(1);

    if (licenseRecords.length === 0) {
      return NextResponse.json({ valid: false, status: 'INVALID_KEY', reason: 'License key not found.', serverTime: now.toISOString(), authorization: authState });
    }

    const license = licenseRecords[0];

    // 2. Check Customer Status
    const userRecords = await db.select().from(softwareUsers).where(eq(softwareUsers.id, license.userId)).limit(1);
    if (userRecords.length === 0 || userRecords[0].status !== 'ACTIVE') {
      return NextResponse.json({ valid: false, status: 'USER_SUSPENDED', reason: 'Customer account suspended or inactive.', serverTime: now.toISOString(), authorization: authState });
    }

    // 3. Check License Status
    if (license.status !== 'ACTIVE') {
      return NextResponse.json({ valid: false, status: license.status, reason: `License status is ${license.status}.`, serverTime: now.toISOString(), authorization: authState });
    }

    // 4. Check Expiry
    if (license.expiresAt && license.expiresAt < now) {
      await db.update(licenses).set({ status: 'EXPIRED' }).where(eq(licenses.id, license.id));
      return NextResponse.json({ valid: false, status: 'EXPIRED', reason: 'License has expired.', serverTime: now.toISOString(), authorization: authState });
    }

    // 5. Verify Device Registration
    const devRecords = await db.select().from(devices).where(eq(devices.deviceFingerprint, deviceFingerprint)).limit(1);
    if (devRecords.length === 0) {
      return NextResponse.json({ valid: false, status: 'UNREGISTERED_DEVICE', reason: 'Device fingerprint not registered for this license.', serverTime: now.toISOString(), authorization: authState });
    }

    const dev = devRecords[0];
    if (dev.status === 'BLOCKED') {
      return NextResponse.json({ valid: false, status: 'DEVICE_BLOCKED', reason: 'Device is blocked by admin.', serverTime: now.toISOString(), authorization: authState });
    }

    // Update last seen & validated timestamp
    await db.update(devices).set({
      lastSeenAt: now,
      appVersion: appVersion || dev.appVersion,
      ipAddress: clientIp,
      status: 'ONLINE',
      updatedAt: now,
    }).where(eq(devices.id, dev.id));

    await db.update(licenses).set({ lastValidatedAt: now }).where(eq(licenses.id, license.id));

    return NextResponse.json({
      valid: true,
      status: 'ACTIVE',
      expiresAt: license.expiresAt,
      serverTime: now.toISOString(),
      authorization: authState,
      reason: null,
    });

  } catch (error: any) {
    console.error('Validate endpoint error:', error);
    return NextResponse.json({ valid: false, status: 'SERVER_ERROR', reason: 'Internal server error' }, { status: 500 });
  }
}
