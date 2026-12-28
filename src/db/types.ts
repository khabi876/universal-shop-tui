/**
 * Unified SQLite Database Client interface.
 * - On Tauri 2 desktop runtime: uses @tauri-apps/plugin-sql against persistent sqlite:universal_shop.db
 * - On Web / Vitest test runtime: uses sql.js (real SQLite compiled to WASM)
 */

export type SqlValue = string | number | null | Uint8Array;

export interface SqlExecuteResult {
  rowsAffected: number;
  lastInsertId?: number;
}

export interface DbClient {
  execute(query: string, bindValues?: SqlValue[]): Promise<SqlExecuteResult>;
  select<T = Record<string, unknown>>(query: string, bindValues?: SqlValue[]): Promise<T[]>;
  execBatch(sql: string): Promise<void>;
  transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T>;
  exportBytes?(): Promise<Uint8Array>;
  close(): Promise<void>;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 using crypto.getRandomValues when available.
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
