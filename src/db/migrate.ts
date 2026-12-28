import { ALL_MIGRATIONS } from './migrations/001_initial';
import { nowIso, type DbClient } from './types';

export async function runMigrations(db: DbClient): Promise<number[]> {
  await db.execBatch(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const rows = await db.select<{ version: number }>('SELECT version FROM schema_migrations ORDER BY version ASC');
  const applied = new Set(rows.map((r) => r.version));
  const newlyApplied: number[] = [];

  for (const migration of ALL_MIGRATIONS) {
    if (applied.has(migration.version)) continue;
    await db.transaction(async (tx) => {
      await tx.execBatch(migration.sql);
      await tx.execute(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.name, nowIso()],
      );
    });
    newlyApplied.push(migration.version);
  }

  return newlyApplied;
}

export async function checkIntegrity(db: DbClient): Promise<{ ok: boolean; details: string }> {
  const rows = await db.select<{ integrity_check: string }>('PRAGMA integrity_check');
  const result = rows[0]?.integrity_check ?? 'unknown';
  return { ok: result === 'ok', details: result };
}
