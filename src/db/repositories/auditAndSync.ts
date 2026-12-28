import { newId, nowIso, type DbClient } from '@/db/types';

export interface AuditEntryInput {
  shopId: string;
  userId?: string | null;
  terminalId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}

export async function logAudit(tx: DbClient, entry: AuditEntryInput): Promise<void> {
  await tx.execute(
    `INSERT INTO audit_logs (id, shop_id, user_id, terminal_id, action, entity_type, entity_id, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      newId(),
      entry.shopId,
      entry.userId ?? null,
      entry.terminalId ?? null,
      entry.action,
      entry.entityType,
      entry.entityId ?? null,
      entry.details ? JSON.stringify(entry.details) : null,
      nowIso(),
    ],
  );
}

export interface SyncOutboxInput {
  shopId: string;
  terminalId?: string | null;
  entityType: string;
  entityId: string;
  operationType: 'insert' | 'update' | 'archive' | 'ledger';
  payload: Record<string, unknown>;
  version?: number;
}

export async function enqueueSyncOperation(tx: DbClient, op: SyncOutboxInput): Promise<string> {
  const opId = newId();
  const ts = nowIso();
  await tx.execute(
    `INSERT INTO sync_operations
     (operation_id, shop_id, terminal_id, entity_type, entity_id, operation_type, version, payload_json, status, retry_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?)`,
    [
      opId,
      op.shopId,
      op.terminalId ?? null,
      op.entityType,
      op.entityId,
      op.operationType,
      op.version ?? 1,
      JSON.stringify(op.payload),
      ts,
      ts,
    ],
  );
  return opId;
}

export interface AuditLogRow {
  id: string;
  shop_id: string;
  user_id: string | null;
  terminal_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details_json: string | null;
  created_at: string;
}

export async function listAuditLogs(
  db: DbClient,
  shopId: string,
  limit = 100,
): Promise<AuditLogRow[]> {
  return db.select<AuditLogRow>(
    `SELECT * FROM audit_logs WHERE shop_id = ? ORDER BY created_at DESC LIMIT ?`,
    [shopId, limit],
  );
}

export interface SyncOperationRow {
  operation_id: string;
  shop_id: string;
  terminal_id: string | null;
  entity_type: string;
  entity_id: string;
  operation_type: string;
  version: number;
  payload_json: string;
  status: 'pending' | 'syncing' | 'acked' | 'failed' | 'conflict';
  retry_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export async function listSyncOperations(
  db: DbClient,
  shopId: string,
  limit = 100,
): Promise<SyncOperationRow[]> {
  return db.select<SyncOperationRow>(
    `SELECT * FROM sync_operations WHERE shop_id = ? ORDER BY created_at DESC LIMIT ?`,
    [shopId, limit],
  );
}

export async function getSyncStats(db: DbClient, shopId: string) {
  const rows = await db.select<{ status: string; cnt: number }>(
    `SELECT status, COUNT(*) as cnt FROM sync_operations WHERE shop_id = ? GROUP BY status`,
    [shopId],
  );
  const stats = { pending: 0, syncing: 0, acked: 0, failed: 0, conflict: 0 };
  for (const r of rows) {
    if (r.status in stats) {
      stats[r.status as keyof typeof stats] = Number(r.cnt);
    }
  }
  return stats;
}

export async function markSyncAcked(db: DbClient, operationId: string): Promise<void> {
  await db.execute(
    `UPDATE sync_operations SET status = 'acked', updated_at = ? WHERE operation_id = ?`,
    [nowIso(), operationId],
  );
}

export async function markSyncFailed(db: DbClient, operationId: string, error: string): Promise<void> {
  await db.execute(
    `UPDATE sync_operations
     SET status = 'failed', retry_count = retry_count + 1, last_error = ?, updated_at = ?
     WHERE operation_id = ?`,
    [error, nowIso(), operationId],
  );
}
