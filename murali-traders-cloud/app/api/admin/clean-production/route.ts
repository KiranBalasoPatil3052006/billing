import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { adminUsers, softwareUsers, subscriptions, licenses, devices, activations, heartbeats, auditLogs } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { sql, count } from 'drizzle-orm';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  if (!isAuthorizedRole(session.role, ['SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Super Admin permissions required' }, { status: 403 });
  }

  try {
    let deletedCount = {
      users: 0,
      subs: 0,
      lics: 0,
      devs: 0,
      acts: 0,
      hbs: 0,
      audit: 0,
    };

    await db.transaction(async (tx) => {
      // 1. Delete activations
      const deletedActs = await tx.delete(activations).returning({ id: activations.id });
      deletedCount.acts = deletedActs.length;

      // 2. Delete heartbeats
      const deletedHbs = await tx.delete(heartbeats).returning({ id: heartbeats.id });
      deletedCount.hbs = deletedHbs.length;

      // 3. Delete devices
      const deletedDevs = await tx.delete(devices).returning({ id: devices.id });
      deletedCount.devs = deletedDevs.length;

      // 4. Delete licenses
      const deletedLics = await tx.delete(licenses).returning({ id: licenses.id });
      deletedCount.lics = deletedLics.length;

      // 5. Delete subscriptions
      const deletedSubs = await tx.delete(subscriptions).returning({ id: subscriptions.id });
      deletedCount.subs = deletedSubs.length;

      // 6. Delete software_users
      const deletedUsers = await tx.delete(softwareUsers).returning({ id: softwareUsers.id });
      deletedCount.users = deletedUsers.length;

      // 7. Delete non-admin audit logs
      const deletedAudit = await tx.delete(auditLogs).where(sql`admin_id IS NULL OR entity_type IN ('CUSTOMER', 'LICENSE', 'DEVICE', 'SUBSCRIPTION', 'TRIAL')`).returning({ id: auditLogs.id });
      deletedCount.audit = deletedAudit.length;
    });

    // Query remaining inventory
    const [postAdmin] = await db.select({ value: count() }).from(adminUsers);
    const [postUser] = await db.select({ value: count() }).from(softwareUsers);
    const [postSub] = await db.select({ value: count() }).from(subscriptions);
    const [postLic] = await db.select({ value: count() }).from(licenses);
    const [postDev] = await db.select({ value: count() }).from(devices);
    const [postAct] = await db.select({ value: count() }).from(activations);
    const [postHb] = await db.select({ value: count() }).from(heartbeats);
    const [postAudit] = await db.select({ value: count() }).from(auditLogs);

    return NextResponse.json({
      success: true,
      deleted: deletedCount,
      counts: {
        adminUsers: postAdmin.value,
        softwareUsers: postUser.value,
        subscriptions: postSub.value,
        licenses: postLic.value,
        devices: postDev.value,
        activations: postAct.value,
        heartbeats: postHb.value,
        auditLogs: postAudit.value,
      }
    });

  } catch (error: any) {
    console.error('Production clean error:', error);
    return NextResponse.json({ success: false, error: error.message || 'Internal server error' }, { status: 500 });
  }
}
