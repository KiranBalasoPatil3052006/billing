import { sqliteAvailable, sqlExecute, sqlQuery, parseJson } from '../persistence/sqliteHelpers'

export type AuditEvent =
  | 'login'
  | 'logout'
  | 'invoice.cancel'
  | 'purchase.cancel'
  | 'stock.adjustment'
  | 'payment'
  | 'user.change'
  | 'permission.change'
  | 'product.import'

export interface AuditRecord {
  event: AuditEvent
  actorId?: string
  entityId?: string
  at: string
  metadata?: Record<string, string>
}

const records: AuditRecord[] = []

export const auditService = {
  record(event: AuditEvent, details: Omit<AuditRecord, 'event' | 'at'> = {}) {
    const at = new Date().toISOString()
    if (sqliteAvailable()) {
      sqlExecute(
        'INSERT INTO audit_logs (id, event, actor_id, entity_id, metadata_json, occurred_at) VALUES (?, ?, ?, ?, ?, ?)',
        [
          crypto.randomUUID(),
          event,
          details.actorId ?? null,
          details.entityId ?? null,
          details.metadata ? JSON.stringify(details.metadata) : null,
          at,
        ]
      )
    } else {
      records.push({ event, at, ...details })
    }
  },
  list(): AuditRecord[] {
    if (sqliteAvailable()) {
      return sqlQuery<Record<string, unknown>>(
        'SELECT event, actor_id, entity_id, metadata_json, occurred_at FROM audit_logs ORDER BY occurred_at DESC'
      ).map(row => ({
        event: row.event as AuditEvent,
        actorId: row.actor_id ? String(row.actor_id) : undefined,
        entityId: row.entity_id ? String(row.entity_id) : undefined,
        at: String(row.occurred_at),
        metadata: row.metadata_json ? parseJson<Record<string, string> | undefined>(row.metadata_json, undefined) : undefined,
      }))
    }
    return records.map(record => ({ ...record, metadata: record.metadata ? { ...record.metadata } : undefined }))
  },
}
