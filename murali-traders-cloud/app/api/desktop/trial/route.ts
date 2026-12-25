import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { softwareUsers, subscriptions, licenses, devices, activations } from '@/db/schema';
import { desktopTrialSchema, getClientIp } from '@/lib/security';
import { generateLicenseKey, calculateExpiryDate } from '@/lib/license';
import { computeUnifiedAuthorization } from '@/lib/authorization';
import { checkRateLimit } from '@/lib/rate-limit';
import { eq } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(`trial_${clientIp}`, 15, 60000);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests. Please try again later.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = desktopTrialSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST', details: parsed.error.format() }, { status: 400 });
    }

    const { deviceFingerprint, deviceName, osName, osVersion, appVersion, customerName, companyName, email, phone } = parsed.data;
    const now = new Date();

    // 1. Check if device fingerprint has ALREADY been registered
    const existingDevice = await db.select().from(devices).where(eq(devices.deviceFingerprint, deviceFingerprint)).limit(1);

    if (existingDevice.length > 0) {
      const dev = existingDevice[0];
      if (dev.licenseId) {
        const existingLicense = await db.select().from(licenses).where(eq(licenses.id, dev.licenseId)).limit(1);
        if (existingLicense.length > 0) {
          const lic = existingLicense[0];
          const authState = await computeUnifiedAuthorization(lic.licenseKey, deviceFingerprint);
          const isExpired = lic.expiresAt ? lic.expiresAt < now : false;
          const remainingDays = lic.expiresAt ? Math.max(0, Math.ceil((lic.expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))) : 0;

          return NextResponse.json({
            success: true,
            status: isExpired ? 'TRIAL_EXPIRED' : lic.status,
            licenseType: lic.licenseType,
            licenseKey: lic.licenseKey,
            expiresAt: lic.expiresAt,
            remainingDays,
            serverTime: now.toISOString(),
            authorization: authState,
            message: isExpired ? '10-Day Free Trial has expired for this device.' : 'Existing license/trial retrieved.',
          });
        }
      }
    }

    // 2. Create new customer for Trial
    const customerCode = `CUST-${Math.floor(100000 + Math.random() * 900000)}`;
    const [newUser] = await db.insert(softwareUsers).values({
      customerCode,
      name: customerName,
      email,
      phone,
      companyName,
      status: 'ACTIVE',
      notes: '10-Day Free Trial Automatic Registration',
    }).returning();

    // 3. Create Trial Subscription (10 Days)
    const trialStart = now;
    const trialExpiry = calculateExpiryDate('TRIAL', trialStart);

    await db.insert(subscriptions).values({
      userId: newUser.id,
      planName: '10-Day Free Trial',
      planType: 'TRIAL',
      status: 'ACTIVE',
      startsAt: trialStart,
      expiresAt: trialExpiry,
      autoRenew: false,
    });

    // 4. Generate Trial License Key
    const licenseKey = generateLicenseKey();
    const [newLicense] = await db.insert(licenses).values({
      userId: newUser.id,
      licenseKey,
      licenseType: 'TRIAL',
      status: 'ACTIVE',
      maxDevices: 1,
      activatedDevices: 1,
      issuedAt: trialStart,
      expiresAt: trialExpiry,
      lastValidatedAt: trialStart,
    }).returning();

    // 5. Register Device
    const [newDevice] = await db.insert(devices).values({
      userId: newUser.id,
      licenseId: newLicense.id,
      deviceFingerprint,
      deviceName,
      osName,
      osVersion,
      appVersion,
      ipAddress: clientIp,
      status: 'ONLINE',
      firstSeenAt: trialStart,
      lastSeenAt: trialStart,
    }).returning();

    // 6. Record Activation
    await db.insert(activations).values({
      userId: newUser.id,
      licenseId: newLicense.id,
      deviceId: newDevice.id,
      activationKeyUsed: licenseKey,
      activatedAt: trialStart,
      status: 'ACTIVE',
      ipAddress: clientIp,
    });

    // 7. Audit log
    await logAuditAction({
      action: 'TRIAL_CREATED',
      entityType: 'LICENSE',
      entityId: newLicense.id,
      description: `10-Day Free Trial registered for device ${deviceName} (${deviceFingerprint})`,
      ipAddress: clientIp,
    });

    const authState = await computeUnifiedAuthorization(licenseKey, deviceFingerprint);

    return NextResponse.json({
      success: true,
      status: 'ACTIVE',
      licenseType: 'TRIAL',
      licenseKey,
      expiresAt: trialExpiry,
      deviceId: newDevice.id,
      userId: newUser.id,
      remainingDays: 10,
      heartbeatIntervalMinutes: 15,
      serverTime: now.toISOString(),
      authorization: authState,
    });

  } catch (error: any) {
    console.error('Trial endpoint error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR', message: 'Internal server error' }, { status: 500 });
  }
}
