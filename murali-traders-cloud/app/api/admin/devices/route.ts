import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { devices, softwareUsers, licenses } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { computeDeviceStatus } from '@/lib/device';
import { getClientIp } from '@/lib/security';
import { desc, eq, sql } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  try {
    const list = await db
      .select({
        device: devices,
        user: {
          id: softwareUsers.id,
          name: softwareUsers.name,
          companyName: softwareUsers.companyName,
          email: softwareUsers.email,
        },
        license: {
          id: licenses.id,
          licenseKey: licenses.licenseKey,
          status: licenses.status,
        },
      })
      .from(devices)
      .leftJoin(softwareUsers, eq(devices.userId, softwareUsers.id))
      .leftJoin(licenses, eq(devices.licenseId, licenses.id))
      .orderBy(desc(devices.lastSeenAt));

    const computedDevices = list.map((item) => {
      const computedStatus = computeDeviceStatus(item.device.lastSeenAt, item.device.status);
      return {
        ...item,
        device: {
          ...item.device,
          computedStatus,
        },
      };
    });

    return NextResponse.json({ success: true, devices: computedDevices });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { deviceId, status, action } = body;
    const clientIp = getClientIp(req);

    if (!deviceId) {
      return NextResponse.json({ error: 'deviceId is required' }, { status: 400 });
    }

    const devRecords = await db.select().from(devices).where(eq(devices.id, deviceId)).limit(1);
    if (devRecords.length === 0) {
      return NextResponse.json({ error: 'Device not found' }, { status: 404 });
    }
    const dev = devRecords[0];

    let targetStatus = status || dev.status;
    let auditAction = `DEVICE_STATUS_${targetStatus}`;
    let auditDesc = `Device ${dev.deviceName} status set to ${targetStatus}`;

    if (action === 'RELEASE_SLOT') {
      targetStatus = 'DEACTIVATED';
      auditAction = 'DEVICE_SLOT_RELEASED';
      auditDesc = `Device slot released for device ${dev.deviceName}`;

      if (dev.licenseId) {
        const licRecords = await db.select().from(licenses).where(eq(licenses.id, dev.licenseId)).limit(1);
        if (licRecords.length > 0) {
          const lic = licRecords[0];
          await db.update(licenses).set({
            activatedDevices: Math.max(0, lic.activatedDevices - 1),
            updatedAt: new Date(),
          }).where(eq(licenses.id, lic.id));
        }
      }

      const [updated] = await db
        .update(devices)
        .set({
          licenseId: null,
          status: 'DEACTIVATED',
          updatedAt: new Date(),
        })
        .where(eq(devices.id, deviceId))
        .returning();

      await logAuditAction({
        adminId: session.id,
        action: auditAction,
        entityType: 'DEVICE',
        entityId: deviceId,
        description: auditDesc,
        ipAddress: clientIp,
      });

      return NextResponse.json({ success: true, device: updated });
    }

    if (action === 'BLOCK' || status === 'BLOCKED') {
      targetStatus = 'BLOCKED';
      auditAction = 'DEVICE_BLOCKED';
      auditDesc = `Device ${dev.deviceName} blocked by admin`;
    } else if (action === 'UNBLOCK' || (dev.status === 'BLOCKED' && (status === 'ACTIVE' || status === 'ONLINE' || status === 'OFFLINE'))) {
      targetStatus = 'OFFLINE';
      auditAction = 'DEVICE_UNBLOCKED';
      auditDesc = `Device ${dev.deviceName} unblocked by admin`;
    } else if (action === 'DEACTIVATE' || status === 'DEACTIVATED') {
      targetStatus = 'DEACTIVATED';
      auditAction = 'DEVICE_DEACTIVATED';
      auditDesc = `Device ${dev.deviceName} deactivated by admin`;
    } else if (action === 'REACTIVATE') {
      targetStatus = 'OFFLINE';
      auditAction = 'DEVICE_REACTIVATED';
      auditDesc = `Device ${dev.deviceName} reactivated by admin`;
    }

    const [updated] = await db
      .update(devices)
      .set({
        status: targetStatus,
        updatedAt: new Date(),
      })
      .where(eq(devices.id, deviceId))
      .returning();

    await logAuditAction({
      adminId: session.id,
      action: auditAction,
      entityType: 'DEVICE',
      entityId: deviceId,
      description: auditDesc,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, device: updated });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
