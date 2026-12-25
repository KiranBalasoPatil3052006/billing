import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { softwareUsers, licenses, devices, subscriptions, auditLogs } from '@/db/schema';
import { getSession } from '@/lib/auth';
import { isDeviceOnline } from '@/lib/device';
import { desc, eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  try {
    const allUsers = await db.select().from(softwareUsers);
    const allLicenses = await db.select().from(licenses);
    const allSubs = await db.select().from(subscriptions);
    const allDevices = await db.select().from(devices);
    const recentLogs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(10);

    const now = new Date();
    const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const onlineDevicesCount = allDevices.filter((d) => isDeviceOnline(d.lastSeenAt, d.status)).length;
    const offlineDevicesCount = allDevices.length - onlineDevicesCount;

    const stats = {
      users: {
        total: allUsers.length,
        active: allUsers.filter((u) => u.status === 'ACTIVE').length,
        suspended: allUsers.filter((u) => u.status === 'SUSPENDED').length,
        deactivated: allUsers.filter((u) => u.status === 'DEACTIVATED').length,
      },
      licenses: {
        total: allLicenses.length,
        active: allLicenses.filter((l) => l.status === 'ACTIVE').length,
        expired: allLicenses.filter((l) => l.status === 'EXPIRED').length,
        revoked: allLicenses.filter((l) => l.status === 'REVOKED').length,
        trial: allLicenses.filter((l) => l.licenseType === 'TRIAL').length,
      },
      subscriptions: {
        total: allSubs.length,
        active: allSubs.filter((s) => s.status === 'ACTIVE').length,
        expiringSoon30Days: allSubs.filter((s) => s.expiresAt && s.expiresAt > now && s.expiresAt <= thirtyDaysFromNow).length,
        expiringSoon7Days: allSubs.filter((s) => s.expiresAt && s.expiresAt > now && s.expiresAt <= sevenDaysFromNow).length,
        expired: allSubs.filter((s) => s.expiresAt && s.expiresAt < now).length,
      },
      devices: {
        total: allDevices.length,
        online: onlineDevicesCount,
        offline: offlineDevicesCount,
        blocked: allDevices.filter((d) => d.status === 'BLOCKED').length,
      },
      appVersions: allDevices.reduce((acc: Record<string, number>, dev) => {
        const ver = dev.appVersion || 'Unknown';
        acc[ver] = (acc[ver] || 0) + 1;
        return acc;
      }, {}),
      recentActivity: recentLogs,
      serverTime: now.toISOString(),
    };

    return NextResponse.json({ success: true, stats });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
