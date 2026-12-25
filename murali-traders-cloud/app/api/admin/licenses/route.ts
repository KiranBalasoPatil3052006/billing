import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { licenses, softwareUsers, subscriptions } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { createLicenseSchema, getClientIp } from '@/lib/security';
import { generateLicenseKey, calculateExpiryDate } from '@/lib/license';
import { desc, eq } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  try {
    const allLicenses = await db
      .select({
        license: licenses,
        user: {
          id: softwareUsers.id,
          name: softwareUsers.name,
          companyName: softwareUsers.companyName,
          customerCode: softwareUsers.customerCode,
          email: softwareUsers.email,
        },
      })
      .from(licenses)
      .leftJoin(softwareUsers, eq(licenses.userId, softwareUsers.id))
      .orderBy(desc(licenses.createdAt));

    return NextResponse.json({ success: true, licenses: allLicenses });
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
    const parsed = createLicenseSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST', details: parsed.error.format() }, { status: 400 });
    }

    const { userId, licenseType, planType, maxDevices, customExpiryDays } = parsed.data;
    const clientIp = getClientIp(req);
    const now = new Date();

    let expiresAt = calculateExpiryDate(planType, now);
    if (customExpiryDays && customExpiryDays > 0) {
      expiresAt = new Date(now);
      expiresAt.setDate(expiresAt.getDate() + customExpiryDays);
    }

    const licenseKey = generateLicenseKey();

    // 1. Create License
    const [newLicense] = await db.insert(licenses).values({
      userId,
      licenseKey,
      licenseType,
      status: 'ACTIVE',
      maxDevices: maxDevices || 1,
      activatedDevices: 0,
      issuedAt: now,
      expiresAt,
    }).returning();

    // 2. Create Subscription Record
    await db.insert(subscriptions).values({
      userId,
      planName: `${planType} Plan`,
      planType,
      status: 'ACTIVE',
      startsAt: now,
      expiresAt,
      autoRenew: false,
    });

    await logAuditAction({
      adminId: session.id,
      action: 'LICENSE_CREATED',
      entityType: 'LICENSE',
      entityId: newLicense.id,
      description: `Generated ${licenseType} license key ${licenseKey} for user ${userId}`,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, license: newLicense });

  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
