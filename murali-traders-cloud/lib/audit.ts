import { db } from './db';
import { auditLogs } from '@/db/schema';

export interface AuditParams {
  adminId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  description: string;
  ipAddress?: string;
}

export async function logAuditAction(params: AuditParams) {
  try {
    await db.insert(auditLogs).values({
      adminId: params.adminId || null,
      action: params.action,
      entityType: params.entityType || 'SYSTEM',
      entityId: params.entityId || null,
      description: params.description,
      ipAddress: params.ipAddress || '127.0.0.1',
    });
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}
