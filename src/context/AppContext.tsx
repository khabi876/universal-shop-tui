import * as React from 'react';
import { getDb } from '@/db/client';
import type { DbClient } from '@/db/types';
import {
  getActiveShop,
  listEnabledModules,
  type ShopRow,
  type UserSession,
} from '@/db/repositories/shopRepo';
import { getSyncStats } from '@/db/repositories/auditAndSync';

export type SyncConnectionState = 'offline' | 'online' | 'syncing' | 'failed';

interface AppContextValue {
  db: DbClient | null;
  shop: ShopRow | null;
  session: UserSession | null;
  enabledModules: string[];
  loading: boolean;
  error: string | null;
  syncState: SyncConnectionState;
  pendingSyncCount: number;
  setSession: (session: UserSession | null) => void;
  setSyncState: (state: SyncConnectionState) => void;
  refreshShop: () => Promise<void>;
  refreshSyncCount: () => Promise<void>;
  logout: () => void;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = React.useState<DbClient | null>(null);
  const [shop, setShop] = React.useState<ShopRow | null>(null);
  const [session, setSession] = React.useState<UserSession | null>(null);
  const [enabledModules, setEnabledModules] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [syncState, setSyncState] = React.useState<SyncConnectionState>('offline');
  const [pendingSyncCount, setPendingSyncCount] = React.useState(0);

  const refreshShop = React.useCallback(async (targetDb?: DbClient) => {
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
  }, [db]);

  const refreshSyncCount = React.useCallback(async () => {
    if (!db || !shop) return;
    const stats = await getSyncStats(db, shop.id);
    setPendingSyncCount(stats.pending + stats.failed);
  }, [db, shop]);

  React.useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const database = await getDb();
        if (!mounted) return;
        setDb(database);
        await refreshShop(database);
      } catch (err) {
        if (!mounted) return;
        setError(err instanceof Error ? err.message : 'Failed to initialize SQLite database.');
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
      enabledModules,
      loading,
      error,
      syncState,
      pendingSyncCount,
      setSession,
      setSyncState,
      refreshShop,
      refreshSyncCount,
      logout,
    }),
    [db, shop, session, enabledModules, loading, error, syncState, pendingSyncCount, refreshShop, refreshSyncCount, logout],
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
