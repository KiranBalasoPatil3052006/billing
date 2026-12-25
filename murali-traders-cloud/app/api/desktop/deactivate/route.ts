import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { licenses, devices, activations } from '@/db/schema';
import { desktopDeactivateSchema, getClientIp } from '@/lib/security';
import { eq, and } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = desktopDeactivateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST' }, { status: 400 });
    }

    const { licenseKey, deviceFingerprint } = parsed.data;
    const clientIp = getClientIp(req);
    const now = new Date();

    // 1. Fetch License
    const licenseRecords = await db.select().from(licenses).where(eq(licenses.licenseKey, licenseKey.trim().toUpperCase())).limit(1);
    if (licenseRecords.length === 0) {
      return NextResponse.json({ success: false, error: 'INVALID_LICENSE' }, { status: 404 });
    }
    const license = licenseRecords[0];

    // 2. Fetch Device
    const devRecords = await db.select().from(devices).where(eq(devices.deviceFingerprint, deviceFingerprint)).limit(1);
    if (devRecords.length === 0) {
      return NextResponse.json({ success: false, error: 'DEVICE_NOT_FOUND' }, { status: 404 });
    }
    const dev = devRecords[0];

    // 3. Update Device Status
    await db.update(devices).set({
      status: 'DEACTIVATED',
      updatedAt: now,
    }).where(eq(devices.id, dev.id));

    // 4. Update License Activated Devices count
    const newCount = Math.max(0, license.activatedDevices - 1);
    await db.update(licenses).set({
      activatedDevices: newCount,
      updatedAt: now,
    }).where(eq(licenses.id, license.id));

    // 5. Update Activation Records
    await db.update(activations).set({
      status: 'DEACTIVATED',
      deactivatedAt: now,
    }).where(and(eq(activations.licenseId, license.id), eq(activations.deviceId, dev.id)));

    // Audit log
    await logAuditAction({
      action: 'DEVICE_DEACTIVATED',
      entityType: 'DEVICE',
      entityId: dev.id,
      description: `Device ${dev.deviceName} (${deviceFingerprint}) deactivated and slot freed for license ${license.licenseKey}`,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      message: 'Device deactivated successfully.',
    });

  } catch (error: any) {
    console.error('Deactivate endpoint error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR' }, { status: 500 });
  }
}
