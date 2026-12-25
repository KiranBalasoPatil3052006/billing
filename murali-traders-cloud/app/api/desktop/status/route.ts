import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const dbUrl = process.env.DATABASE_URL || '';
  const maskedUrl = dbUrl.replace(/:([^@]+)@/, ':****@');
  const passMatch = dbUrl.match(/:([^@]+)@/);
  const pass = passMatch ? passMatch[1] : '';
  const passMasked = pass ? pass.slice(0, 5) + '...' + pass.slice(-4) : 'none';
  return NextResponse.json({
    status: 'ONLINE',
    service: 'Murali Traders Cloud Licensing API',
    apiVersion: '1.0.0',
    timestamp: new Date().toISOString(),
    maskedUrl,
    passMasked,
  });
}
