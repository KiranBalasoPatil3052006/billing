import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { softwareUsers, licenses, devices, subscriptions } from '@/db/schema';
import { getSession, isAuthorizedRole } from '@/lib/auth';
import { createSoftwareUserSchema, getClientIp } from '@/lib/security';
import { desc, eq, like, or } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search') || '';
  const statusFilter = searchParams.get('status');

  try {
    let query = db.select().from(softwareUsers);

    const users = await query.orderBy(desc(softwareUsers.createdAt));

    let filtered = users;
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.companyName.toLowerCase().includes(q) ||
          u.customerCode.toLowerCase().includes(q) ||
          u.phone.includes(q)
      );
    }

    if (statusFilter && statusFilter !== 'ALL') {
      filtered = filtered.filter((u) => u.status === statusFilter);
    }

    return NextResponse.json({ success: true, users: filtered });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (!isAuthorizedRole(session.role, ['ADMIN', 'SUPER_ADMIN'])) {
    return NextResponse.json({ error: 'FORBIDDEN', message: 'Admin permissions required' }, { status: 403 });
  }


  try {
    const body = await req.json();
    const parsed = createSoftwareUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_REQUEST', details: parsed.error.format() }, { status: 400 });
    }

    const { name, email, phone, companyName, address, notes } = parsed.data;
    const clientIp = getClientIp(req);
    const customerCode = `CUST-${Math.floor(100000 + Math.random() * 900000)}`;

    const [newUser] = await db.insert(softwareUsers).values({
      customerCode,
      name,
      email,
      phone,
      companyName,
      address: address || null,
      notes: notes || null,
      status: 'ACTIVE',
    }).returning();

    await logAuditAction({
      adminId: session.id,
      action: 'USER_CREATED',
      entityType: 'SOFTWARE_USER',
      entityId: newUser.id,
      description: `Created new customer ${name} (${companyName})`,
      ipAddress: clientIp,
    });

    return NextResponse.json({ success: true, user: newUser });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
