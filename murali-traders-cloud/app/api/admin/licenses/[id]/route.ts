import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { licenses } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { getClientIp } from '@/lib/security';
import { generateLicenseKey } from '@/lib/license';
import { eq } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }

  try {
    const licenseId = params.id;
    const body = await req.json();
    const clientIp = getClientIp(req);

    const existing = await db.select().from(licenses).where(eq(licenses.id, licenseId)).limit(1);
    if (existing.length === 0) return NextResponse.json({ error: 'License not found' }, { status: 404 });

    const lic = existing[0];
    let newExpiresAt = lic.expiresAt;
    let newStatus = body.status ?? lic.status;
    let newMaxDevices = body.maxDevices ?? lic.maxDevices;
    let newLicenseKey = lic.licenseKey;
    let actionType = `LICENSE_MODIFIED_${newStatus}`;
    let auditDesc = `Updated license ${lic.licenseKey} (Status: ${newStatus}, Max Devices: ${newMaxDevices})`;

    if (body.action === 'REVOKE' || body.status === 'REVOKED') {
      newStatus = 'REVOKED';
      actionType = 'LICENSE_REVOKED';
      auditDesc = `Revoked license key ${lic.licenseKey}`;
    } else if (body.action === 'SUSPEND' || body.status === 'SUSPENDED') {
      newStatus = 'SUSPENDED';
      actionType = 'LICENSE_SUSPENDED';
      auditDesc = `Suspended license key ${lic.licenseKey}`;
    } else if (body.action === 'REACTIVATE' || body.status === 'ACTIVE') {
      newStatus = 'ACTIVE';
      actionType = 'LICENSE_REACTIVATED';
      auditDesc = `Reactivated license key ${lic.licenseKey}`;
    } else if (body.action === 'REPLACE_KEY') {
      newLicenseKey = generateLicenseKey();
      actionType = 'LICENSE_REPLACED';
      auditDesc = `Replaced license key ${lic.licenseKey} with new key ${newLicenseKey}`;
    } else if (body.action === 'EXTEND' || body.extendDays) {
      const extendDays = typeof body.extendDays === 'number' ? body.extendDays : 30;
      const baseDate = lic.expiresAt && lic.expiresAt > new Date() ? new Date(lic.expiresAt) : new Date();
      baseDate.setDate(baseDate.getDate() + extendDays);
      newExpiresAt = baseDate;
      actionType = 'LICENSE_EXTENDED';
      auditDesc = `Extended license key ${lic.licenseKey} by ${extendDays} days to ${newExpiresAt.toISOString()}`;
    } else if (body.expiresAt) {
      newExpiresAt = new Date(body.expiresAt);
    }

    const [updated] = await db
      .update(licenses)
      .set({
        licenseKey: newLicenseKey,
        status: newStatus,
        maxDevices: newMaxDevices,
        expiresAt: newExpiresAt,
        updatedAt: new Date(),
      })
      .where(eq(licenses.id, licenseId))
      .returning();

    await logAuditAction({
      adminId: session.id,
      action: actionType,
      entityType: 'LICENSE',
      entityId: licenseId,
      description: auditDesc,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, license: updated });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
