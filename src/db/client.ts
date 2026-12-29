import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { runMigrations } from './migrate';
import { isTauriRuntime, type DbClient, type SqlExecuteResult, type SqlValue } from './types';

const IDB_NAME = 'universal_shop_tui_sqlite';
const IDB_STORE = 'db_files';
const IDB_KEY = 'universal_shop.db';

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function loadPersistedBytes(): Promise<Uint8Array | null> {
  const idb = await openIdb();
  if (!idb) return null;
  return new Promise((resolve) => {
    const tx = idb.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
    req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null);
    req.onerror = () => resolve(null);
  });
}

async function savePersistedBytes(bytes: Uint8Array): Promise<void> {
  const idb = await openIdb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    const tx = idb.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export class SqlJsClient implements DbClient {
  private readonly db: SqlJsDatabase;
  private readonly persistToIdb: boolean;
  private inTransaction = false;

  constructor(db: SqlJsDatabase, persistToIdb: boolean) {
    this.db = db;
    this.persistToIdb = persistToIdb;
  }

  private async maybePersist(): Promise<void> {
    if (!this.persistToIdb || this.inTransaction) return;
    await savePersistedBytes(this.db.export());
  }

  async execute(query: string, bindValues: SqlValue[] = []): Promise<SqlExecuteResult> {
    this.db.run(query, bindValues);
    const changes = this.db.getRowsModified();
    await this.maybePersist();
    return { rowsAffected: changes };
  }

  async select<T = Record<string, unknown>>(
    query: string,
    bindValues: SqlValue[] = [],
  ): Promise<T[]> {
    const stmt = this.db.prepare(query);
    try {
      stmt.bind(bindValues);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  async execBatch(sql: string): Promise<void> {
    this.db.exec(sql);
    await this.maybePersist();
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    if (this.inTransaction) {
      return fn(this);
    }
    this.inTransaction = true;
    this.db.exec('BEGIN TRANSACTION;');
    try {
      const result = await fn(this);
      this.db.exec('COMMIT;');
      this.inTransaction = false;
      await this.maybePersist();
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      this.inTransaction = false;
      throw err;
    }
  }

  async exportBytes(): Promise<Uint8Array> {
    return this.db.export();
  }

  async close(): Promise<void> {
    await this.maybePersist();
    this.db.close();
  }
}

export async function createInMemoryTestDb(): Promise<DbClient> {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  const client = new SqlJsClient(db, false);
  await runMigrations(client);
  return client;
}

/**
 * Splits a SQL script into executable statements while stripping single-line `--` comments.
 * Crucial: a `-- comment` preceding `CREATE TABLE ...;` must NOT cause the statement to be skipped.
 */
export function splitSqlStatements(sql: string): string[] {
  const withoutComments = sql
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trimStart();
      if (trimmed.startsWith('--')) return '';
      return line;
    })
    .join('\n');

  return withoutComments
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

class TauriSqlClient implements DbClient {
  private readonly inner: {
    execute(q: string, b?: unknown[]): Promise<{ rowsAffected: number; lastInsertId?: number }>;
    select<T>(q: string, b?: unknown[]): Promise<T>;
    close(): Promise<boolean>;
  };

  constructor(inner: TauriSqlClient['inner']) {
    this.inner = inner;
  }

  async execute(query: string, bindValues: SqlValue[] = []): Promise<SqlExecuteResult> {
    return this.inner.execute(query, bindValues);
  }

  async select<T = Record<string, unknown>>(
    query: string,
    bindValues: SqlValue[] = [],
  ): Promise<T[]> {
    return this.inner.select<T[]>(query, bindValues);
  }

  async execBatch(sql: string): Promise<void> {
    const statements = splitSqlStatements(sql);
    for (const stmt of statements) {
      await this.inner.execute(stmt);
    }
  }

  async transaction<T>(fn: (tx: DbClient) => Promise<T>): Promise<T> {
    // @tauri-apps/plugin-sql uses a connection pool where separate execute() calls
    // may not share transaction state. Execute sequentially via this client.
    return fn(this);
  }

  async close(): Promise<void> {
    await this.inner.close();
  }
}

let singletonPromise: Promise<DbClient> | null = null;

export async function getDb(): Promise<DbClient> {
  if (singletonPromise) return singletonPromise;

  singletonPromise = (async () => {
    if (isTauriRuntime()) {
      const { default: Database } = await import('@tauri-apps/plugin-sql');
      const nativeDb = await Database.load('sqlite:universal_shop.db');
      const client = new TauriSqlClient(nativeDb);
      await runMigrations(client);
      return client;
    }

    const SQL = await initSqlJs({
      locateFile: () => sqlWasmUrl,
    });
    const saved = await loadPersistedBytes();
    const db = saved ? new SQL.Database(saved) : new SQL.Database();
    const client = new SqlJsClient(db, true);
    await runMigrations(client);
    return client;
  })();

  return singletonPromise;
}

export async function restoreDbFromBytes(bytes: Uint8Array): Promise<void> {
  if (isTauriRuntime()) {
    throw new Error('Use the native Windows backup restore command inside Tauri desktop.');
  }
  await savePersistedBytes(bytes);
  singletonPromise = null;
}

export function resetDbSingletonForTests(): void {
  singletonPromise = null;
}
