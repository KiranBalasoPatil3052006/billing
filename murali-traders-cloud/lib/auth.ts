import bcrypt from 'bcryptjs';
import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';

function getSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET || (process.env.NODE_ENV === 'test' || process.env.VITEST ? 'test-auth-secret-key-min-32-chars-long!!' : undefined);
  if (!secret) {
    throw new Error('AUTH_SECRET environment variable is not configured. Server cannot start securely.');
  }
  return new TextEncoder().encode(secret);
}

const COOKIE_NAME = 'murali_cloud_session';

export interface AdminPayload {
  id: string;
  email: string;
  username: string;
  name: string;
  role: string;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = await bcrypt.genSalt(10);
  return bcrypt.hash(password, salt);
}

export async function comparePasswords(plain: string, hashed: string): Promise<boolean> {
  return bcrypt.compare(plain, hashed);
}

export async function signToken(payload: AdminPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('24h')
    .sign(getSecretKey());
}

export async function verifyToken(token: string): Promise<AdminPayload | null> {
  try {
    const verified = await jwtVerify(token, getSecretKey());
    return verified.payload as unknown as AdminPayload;
  } catch {
    return null;
  }
}

export async function setSessionCookie(payload: AdminPayload) {
  const token = await signToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 60 * 60 * 24, // 1 day
    path: '/',
  });
}

export async function getSession(): Promise<AdminPayload | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(COOKIE_NAME)?.value;
    if (!token) return null;
    return await verifyToken(token);
  } catch {
    return null;
  }
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export function isAuthorizedRole(sessionRole: string | undefined, allowedRoles: string[]): boolean {
  if (!sessionRole) return false;
  if (sessionRole === 'SUPER_ADMIN') return true;
  return allowedRoles.includes(sessionRole);
}
