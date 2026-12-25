import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { subscriptions, softwareUsers, licenses } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { getClientIp } from '@/lib/security';
import { calculateExpiryDate } from '@/lib/license';
import { desc, eq } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  try {
    const list = await db
      .select({
        subscription: subscriptions,
        user: {
          id: softwareUsers.id,
          name: softwareUsers.name,
          companyName: softwareUsers.companyName,
          email: softwareUsers.email,
        },
      })
      .from(subscriptions)
      .leftJoin(softwareUsers, eq(subscriptions.userId, softwareUsers.id))
      .orderBy(desc(subscriptions.createdAt));

    return NextResponse.json({ success: true, subscriptions: list });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }


  try {
    const body = await req.json();
    const { userId, planType, extendDays, autoRenew } = body;
    const clientIp = getClientIp(req);
    const now = new Date();

    let expiresAt = calculateExpiryDate(planType, now);
    if (extendDays && typeof extendDays === 'number') {
      expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + extendDays);
    }

    const [newSub] = await db.insert(subscriptions).values({
      userId,
      planName: `${planType} Subscription`,
      planType,
      status: 'ACTIVE',
      startsAt: now,
      expiresAt,
      autoRenew: autoRenew ?? false,
    }).returning();

    // Sync any active licenses for this user
    const userLicenses = await db.select().from(licenses).where(eq(licenses.userId, userId));
    for (const lic of userLicenses) {
      await db.update(licenses).set({
        status: 'ACTIVE',
        expiresAt,
        updatedAt: now,
      }).where(eq(licenses.id, lic.id));
    }

    await logAuditAction({
      adminId: session.id,
      action: 'SUBSCRIPTION_RENEWED',
      entityType: 'SUBSCRIPTION',
      entityId: newSub.id,
      description: `Subscription ${planType} created/renewed for user ${userId}, expires on ${expiresAt.toISOString()}`,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, subscription: newSub });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
