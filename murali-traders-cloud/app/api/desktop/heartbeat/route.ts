import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { licenses, devices, heartbeats } from '@/db/schema';
import { desktopHeartbeatSchema, getClientIp } from '@/lib/security';
import { computeUnifiedAuthorization } from '@/lib/authorization';
import { checkRateLimit } from '@/lib/rate-limit';
import { eq } from 'drizzle-orm';

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(`heartbeat_${clientIp}`, 120, 60000);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: 'RATE_LIMIT_EXCEEDED' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = desktopHeartbeatSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST' }, { status: 400 });
    }

    const { licenseKey, deviceFingerprint, appVersion } = parsed.data;
    const now = new Date();

    // 1. Fetch license
    const licenseRecords = await db.select().from(licenses).where(eq(licenses.licenseKey, licenseKey.trim().toUpperCase())).limit(1);

    if (licenseRecords.length === 0) {
      return NextResponse.json({ success: false, error: 'INVALID_LICENSE' }, { status: 404 });
    }

    const license = licenseRecords[0];

    // 2. Fetch device
    const devRecords = await db.select().from(devices).where(eq(devices.deviceFingerprint, deviceFingerprint)).limit(1);

    if (devRecords.length === 0) {
      return NextResponse.json({ success: false, error: 'DEVICE_NOT_FOUND' }, { status: 404 });
    }

    const dev = devRecords[0];

    // Compute authorization state
    const authState = await computeUnifiedAuthorization(licenseKey, deviceFingerprint);

    if (dev.status !== 'BLOCKED') {
      // Update device telemetry only if not blocked
      await db.update(devices).set({
        lastSeenAt: now,
        ipAddress: clientIp,
        appVersion: appVersion || dev.appVersion,
        status: 'ONLINE',
        updatedAt: now,
      }).where(eq(devices.id, dev.id));

      await db.update(licenses).set({ lastValidatedAt: now }).where(eq(licenses.id, license.id));

      // Insert heartbeat record
      await db.insert(heartbeats).values({
        deviceId: dev.id,
        licenseId: license.id,
        ipAddress: clientIp,
        appVersion: appVersion || dev.appVersion,
        status: 'OK',
        createdAt: now,
      });
    }

    const isExpired = license.expiresAt ? license.expiresAt < now : false;
    const currentStatus = isExpired ? 'EXPIRED' : license.status;

    return NextResponse.json({
      success: true,
      serverTime: now.toISOString(),
      status: currentStatus,
      expiresAt: license.expiresAt,
      authorization: authState,
    });

  } catch (error: any) {
    console.error('Heartbeat error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR' }, { status: 500 });
  }
}
