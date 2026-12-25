import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { softwareUsers, licenses, devices, subscriptions, activations, auditLogs } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { getClientIp } from '@/lib/security';
import { eq, desc } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';
import { checkRateLimit } from '@/lib/rate-limit';
export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  try {
    const userId = params.id;

    const userList = await db.select().from(softwareUsers).where(eq(softwareUsers.id, userId)).limit(1);
    if (userList.length === 0) {
      return NextResponse.json({ success: false, error: 'User not found' }, { status: 404 });
    }

    const user = userList[0];
    const userLicenses = await db.select().from(licenses).where(eq(licenses.userId, userId)).orderBy(desc(licenses.createdAt));
    const userDevices = await db.select().from(devices).where(eq(devices.userId, userId)).orderBy(desc(devices.lastSeenAt));
    const userSubs = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).orderBy(desc(subscriptions.createdAt));
    const userActivations = await db.select().from(activations).where(eq(activations.userId, userId)).orderBy(desc(activations.activatedAt));

    return NextResponse.json({
      success: true,
      user,
      licenses: userLicenses,
      devices: userDevices,
      subscriptions: userSubs,
      activations: userActivations,
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }
// Rate limit check (key based on admin ID and endpoint)
const rate = checkRateLimit(`admin_${session.id}_users_patch`, 30, 60000);
if (!rate.allowed) {
  return NextResponse.json({ error: 'RATE_LIMIT_EXCEEDED', retryAfter: rate.resetMs }, { status: 429 });
}


  try {
    const userId = params.id;
    const body = await req.json();
    const clientIp = getClientIp(req);

    const userList = await db.select().from(softwareUsers).where(eq(softwareUsers.id, userId)).limit(1);
    if (userList.length === 0) return NextResponse.json({ error: 'User not found' }, { status: 404 });

    const updated = await db.update(softwareUsers).set({
      name: body.name ?? userList[0].name,
      email: body.email ?? userList[0].email,
      phone: body.phone ?? userList[0].phone,
      companyName: body.companyName ?? userList[0].companyName,
      status: body.status ?? userList[0].status,
      notes: body.notes ?? userList[0].notes,
      updatedAt: new Date(),
    }).where(eq(softwareUsers.id, userId)).returning();

    await logAuditAction({
      adminId: session.id,
      action: `USER_UPDATED_${body.status || 'EDIT'}`,
      entityType: 'SOFTWARE_USER',
      entityId: userId,
      description: `Updated customer ${userList[0].name} status to ${body.status || userList[0].status}`,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, user: updated[0] });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
