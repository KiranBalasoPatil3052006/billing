import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { subscriptions, licenses } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { getClientIp } from '@/lib/security';
import { calculateExpiryDate } from '@/lib/license';
import { eq } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }

  try {
    const subId = params.id;
    const body = await req.json();
    const clientIp = getClientIp(req);
    const now = new Date();

    const existing = await db.select().from(subscriptions).where(eq(subscriptions.id, subId)).limit(1);
    if (existing.length === 0) return NextResponse.json({ error: 'Subscription not found' }, { status: 404 });

    const sub = existing[0];
    let newStatus = body.status ?? sub.status;
    let newPlanType = body.planType ?? sub.planType;
    let newPlanName = body.planName ?? `${newPlanType} Plan`;
    let newExpiresAt = sub.expiresAt;
    let actionType = `SUBSCRIPTION_UPDATED_${newStatus}`;
    let auditDesc = `Updated subscription ${sub.id} to status ${newStatus}`;

    if (body.action === 'RENEW' || body.action === 'EXTEND') {
      const extendDays = typeof body.extendDays === 'number' ? body.extendDays : undefined;
      newExpiresAt = calculateExpiryDate(newPlanType, now);
      if (extendDays) {
        newExpiresAt = new Date(now);
        newExpiresAt.setDate(newExpiresAt.getDate() + extendDays);
      }
      newStatus = 'ACTIVE';
      actionType = body.action === 'RENEW' ? 'SUBSCRIPTION_RENEWED' : 'SUBSCRIPTION_EXTENDED';
      auditDesc = `Renewed/extended subscription ${sub.id} (${newPlanType}) until ${newExpiresAt.toISOString()}`;
    } else if (body.action === 'CANCEL') {
      newStatus = 'CANCELLED';
      actionType = 'SUBSCRIPTION_CANCELLED';
      auditDesc = `Cancelled subscription ${sub.id}`;
    } else if (body.action === 'REACTIVATE') {
      newStatus = 'ACTIVE';
      if (!newExpiresAt || newExpiresAt < now) {
        newExpiresAt = calculateExpiryDate(newPlanType, now);
      }
      actionType = 'SUBSCRIPTION_REACTIVATED';
      auditDesc = `Reactivated subscription ${sub.id}`;
    } else if (body.action === 'MARK_LIFETIME' || newPlanType === 'LIFETIME') {
      newPlanType = 'LIFETIME';
      newPlanName = 'Lifetime Enterprise License';
      newStatus = 'LIFETIME';
      const farFuture = new Date(now);
      farFuture.setFullYear(farFuture.getFullYear() + 100);
      newExpiresAt = farFuture;
      actionType = 'SUBSCRIPTION_LIFETIME_MARKED';
      auditDesc = `Marked subscription ${sub.id} as LIFETIME`;
    }

    const [updated] = await db
      .update(subscriptions)
      .set({
        planName: newPlanName,
        planType: newPlanType,
        status: newStatus,
        expiresAt: newExpiresAt,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, subId))
      .returning();

    // Synchronize linked active licenses for this user
    const userLicenses = await db.select().from(licenses).where(eq(licenses.userId, sub.userId));
    for (const lic of userLicenses) {
      await db.update(licenses).set({
        status: newStatus === 'CANCELLED' || newStatus === 'EXPIRED' ? 'EXPIRED' : 'ACTIVE',
        expiresAt: newExpiresAt,
        updatedAt: now,
      }).where(eq(licenses.id, lic.id));
    }

    await logAuditAction({
      adminId: session.id,
      action: actionType,
      entityType: 'SUBSCRIPTION',
      entityId: subId,
      description: auditDesc,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, subscription: updated });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
