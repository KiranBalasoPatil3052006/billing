import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { adminUsers } from '@/db/schema';
import { adminLoginSchema, getClientIp } from '@/lib/security';
import { comparePasswords, setSessionCookie, hashPassword } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { eq, or } from 'drizzle-orm';
import { logAuditAction } from '@/lib/audit';

export async function POST(req: NextRequest) {
  try {
    const clientIp = getClientIp(req);
    const rate = checkRateLimit(`login_${clientIp}`, 10, 60000);
    if (!rate.allowed) {
      return NextResponse.json({ success: false, error: 'RATE_LIMIT_EXCEEDED', message: 'Too many login attempts. Please try again later.' }, { status: 429 });
    }

    const body = await req.json();
    const parsed = adminLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json({ success: false, error: 'INVALID_CREDENTIALS', message: 'Username and password are required.' }, { status: 400 });
    }

    const { usernameOrEmail, password } = parsed.data;

    // 1. Search for user by username or email
    let usersList = await db
      .select()
      .from(adminUsers)
      .where(or(eq(adminUsers.username, usernameOrEmail.trim()), eq(adminUsers.email, usernameOrEmail.trim().toLowerCase())))
      .limit(1);

    // Initial superadmin fallback if database is empty & matching ENV credentials
    if (usersList.length === 0) {
      const initEmail = process.env.ADMIN_INITIAL_EMAIL || 'admin@muralitraders.com';
      const initUsername = process.env.ADMIN_INITIAL_USERNAME || 'admin';
      const initPassword = process.env.ADMIN_INITIAL_PASSWORD || 'ChangeMeInProduction!2026';

      if (
        (usernameOrEmail === initUsername || usernameOrEmail.toLowerCase() === initEmail.toLowerCase()) &&
        password === initPassword
      ) {
        const hashedPassword = await hashPassword(initPassword);
        const [createdAdmin] = await db
          .insert(adminUsers)
          .values({
            name: 'Super Administrator',
            email: initEmail,
            username: initUsername,
            passwordHash: hashedPassword,
            role: 'SUPER_ADMIN',
            status: 'ACTIVE',
            lastLoginAt: new Date(),
          })
          .returning();

        usersList = [createdAdmin];
      }
    }

    if (usersList.length === 0) {
      await logAuditAction({
        action: 'ADMIN_LOGIN_FAILED',
        entityType: 'ADMIN',
        description: `Failed login attempt for username/email: ${usernameOrEmail}`,
        ipAddress: clientIp,
      });
      return NextResponse.json({ success: false, error: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' }, { status: 401 });
    }

    const user = usersList[0];

    if (user.status !== 'ACTIVE') {
      await logAuditAction({
        adminId: user.id,
        action: 'ADMIN_LOGIN_DISABLED',
        entityType: 'ADMIN',
        entityId: user.id,
        description: `Attempted login to disabled account ${user.username}`,
        ipAddress: clientIp,
      });
      return NextResponse.json({ success: false, error: 'ACCOUNT_DISABLED', message: 'Admin account has been disabled.' }, { status: 403 });
    }

    const isMatch = await comparePasswords(password, user.passwordHash);
    if (!isMatch) {
      await logAuditAction({
        adminId: user.id,
        action: 'ADMIN_LOGIN_FAILED',
        entityType: 'ADMIN',
        entityId: user.id,
        description: `Invalid password attempt for account ${user.username}`,
        ipAddress: clientIp,
      });
      return NextResponse.json({ success: false, error: 'INVALID_CREDENTIALS', message: 'Invalid username or password.' }, { status: 401 });
    }

    // Update lastLoginAt
    const now = new Date();
    await db.update(adminUsers).set({ lastLoginAt: now }).where(eq(adminUsers.id, user.id));

    // Set session cookie
    const payload = {
      id: user.id,
      email: user.email,
      username: user.username,
      name: user.name,
      role: user.role,
    };

    await setSessionCookie(payload);

    // Audit log
    await logAuditAction({
      adminId: user.id,
      action: 'ADMIN_LOGIN',
      entityType: 'ADMIN',
      entityId: user.id,
      description: `Admin ${user.username} logged in successfully`,
      ipAddress: clientIp,
    });

    return NextResponse.json({
      success: true,
      user: payload,
    });

  } catch (error: any) {
    console.error('Login error:', error);
    return NextResponse.json({ success: false, error: 'SERVER_ERROR', message: 'Authentication service error' }, { status: 500 });
  }
}
