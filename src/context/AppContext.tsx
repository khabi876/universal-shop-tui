import * as React from 'react';
import { getDb } from '@/db/client';
import { newId, nowIso, type DbClient } from '@/db/types';
import {
  getActiveShop,
  listEnabledModules,
  type ShopRow,
  type UserSession,
} from '@/db/repositories/shopRepo';
import { getSyncStats } from '@/db/repositories/auditAndSync';
import {
  isOfflineGraceValid,
  verifyTerminalOnline,
  type LicenseEntitlement,
} from '@/lib/licenseClient';

export type SyncConnectionState = 'offline' | 'online' | 'syncing' | 'failed';

const LICENSE_SETTING_KEY = 'central_license_entitlement';

interface AppContextValue {
  db: DbClient | null;
  shop: ShopRow | null;
  session: UserSession | null;
  license: LicenseEntitlement | null;
  licenseBanner: string | null;
  enabledModules: string[];
  loading: boolean;
  error: string | null;
  syncState: SyncConnectionState;
  pendingSyncCount: number;
  setSession: (session: UserSession | null) => void;
  setSyncState: (state: SyncConnectionState) => void;
  saveLicenseEntitlement: (ent: LicenseEntitlement) => Promise<void>;
  refreshShop: () => Promise<void>;
  refreshSyncCount: () => Promise<void>;
  logout: () => void;
}

const AppContext = React.createContext<AppContextValue | null>(null);

async function readStoredLicense(database: DbClient): Promise<LicenseEntitlement | null> {
  const rows = await database.select<{ setting_value: string }>(
    `SELECT setting_value FROM application_settings WHERE shop_id IS NULL AND setting_key = ? LIMIT 1`,
    [LICENSE_SETTING_KEY],
  );
  if (!rows[0]?.setting_value) return null;
  try {
    return JSON.parse(rows[0].setting_value) as LicenseEntitlement;
  } catch {
    return null;
  }
}

async function writeStoredLicense(database: DbClient, ent: LicenseEntitlement): Promise<void> {
  const existing = await database.select<{ id: string }>(
    `SELECT id FROM application_settings WHERE shop_id IS NULL AND setting_key = ? LIMIT 1`,
    [LICENSE_SETTING_KEY],
  );
  const ts = nowIso();
  const payload = JSON.stringify(ent);
  if (existing[0]) {
    await database.execute(
      `UPDATE application_settings SET setting_value = ?, updated_at = ? WHERE id = ?`,
      [payload, ts, existing[0].id],
    );
  } else {
    await database.execute(
      `INSERT INTO application_settings (id, shop_id, setting_key, setting_value, updated_at)
       VALUES (?, NULL, ?, ?, ?)`,
      [newId(), LICENSE_SETTING_KEY, payload, ts],
    );
  }
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = React.useState<DbClient | null>(null);
  const [shop, setShop] = React.useState<ShopRow | null>(null);
  const [session, setSession] = React.useState<UserSession | null>(null);
  const [license, setLicense] = React.useState<LicenseEntitlement | null>(null);
  const [licenseBanner, setLicenseBanner] = React.useState<string | null>(null);
  const [enabledModules, setEnabledModules] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [syncState, setSyncState] = React.useState<SyncConnectionState>('offline');
  const [pendingSyncCount, setPendingSyncCount] = React.useState(0);

  const refreshShop = React.useCallback(
    async (targetDb?: DbClient) => {
      const activeDb = targetDb ?? db;
      if (!activeDb) return;
      const activeShop = await getActiveShop(activeDb);
      setShop(activeShop);
      if (activeShop) {
        const mods = await listEnabledModules(activeDb, activeShop.id);
        setEnabledModules(mods);
        const stats = await getSyncStats(activeDb, activeShop.id);
        setPendingSyncCount(stats.pending + stats.failed);
      } else {
        setEnabledModules([]);
        setPendingSyncCount(0);
      }
    },
    [db],
  );

  const refreshSyncCount = React.useCallback(async () => {
    if (!db || !shop) return;
    const stats = await getSyncStats(db, shop.id);
    setPendingSyncCount(stats.pending + stats.failed);
  }, [db, shop]);

  const saveLicenseEntitlement = React.useCallback(
    async (ent: LicenseEntitlement) => {
      if (!db) return;
      await writeStoredLicense(db, ent);
      setLicense(ent);
      setLicenseBanner(null);
      setSyncState('online');
    },
    [db],
  );

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const database = await getDb();
        if (!mounted) return;
        setDb(database);

        const stored = await readStoredLicense(database);
        if (stored) {
          const check = await verifyTerminalOnline(stored.terminal_id);
          if (!mounted) return;
          if (check.ok) {
            await writeStoredLicense(database, check.entitlement);
            setLicense(check.entitlement);
            setSyncState('online');
          } else if (check.revoked) {
            setLicense(null);
            setLicenseBanner(`LOCKED: ${check.error}`);
            setSyncState('failed');
          } else if (isOfflineGraceValid(stored)) {
            setLicense(stored);
            setSyncState('offline');
          } else {
            setLicense(null);
            setLicenseBanner('Offline grace period expired. Connect to the internet to re-verify.');
            setSyncState('failed');
          }
        }

        await refreshShop(database);
      } catch (err) {
        if (!mounted) return;
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === 'string'
              ? err
              : JSON.stringify(err) || 'Failed to initialize SQLite database.';
        setError(msg);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const logout = React.useCallback(() => {
    setSession(null);
  }, []);

  const value = React.useMemo<AppContextValue>(
    () => ({
      db,
      shop,
      session,
      license,
      licenseBanner,
      enabledModules,
      loading,
      error,
      syncState,
      pendingSyncCount,
      setSession,
      setSyncState,
      saveLicenseEntitlement,
      refreshShop,
      refreshSyncCount,
      logout,
    }),
    [
      db,
      shop,
      session,
      license,
      licenseBanner,
      enabledModules,
      loading,
      error,
      syncState,
      pendingSyncCount,
      saveLicenseEntitlement,
      refreshShop,
      refreshSyncCount,
      logout,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
