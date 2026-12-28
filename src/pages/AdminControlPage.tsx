import * as React from 'react';
import { KeyRound, ShieldAlert, Trash2, MonitorSmartphone, RefreshCw } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import {
  createActivationKey,
  deleteUnusedActivationKey,
  listActivationKeys,
  listTerminals,
  redeemActivationKey,
  revokeTerminal,
} from '@/db/repositories/shopRepo';
import { getSyncStats, listSyncOperations } from '@/db/repositories/auditAndSync';

export function AdminControlPage() {
  const { db, shop, session, refreshSyncCount } = useApp();
  const [terminals, setTerminals] = React.useState<Awaited<ReturnType<typeof listTerminals>>>([]);
  const [keys, setKeys] = React.useState<Awaited<ReturnType<typeof listActivationKeys>>>([]);
  const [syncStats, setSyncStats] = React.useState({ pending: 0, syncing: 0, acked: 0, failed: 0, conflict: 0 });
  const [syncOpsCount, setSyncOpsCount] = React.useState(0);

  const [keyLabel, setKeyLabel] = React.useState('');
  const [keyExpiry, setKeyExpiry] = React.useState('');
  const [issuedOnce, setIssuedOnce] = React.useState<string | null>(null);

  const [activateKey, setActivateKey] = React.useState('');
  const [activateName, setActivateName] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [t, k, s, ops] = await Promise.all([
      listTerminals(db, shop.id),
      listActivationKeys(db, shop.id),
      getSyncStats(db, shop.id),
      listSyncOperations(db, shop.id, 100),
    ]);
    setTerminals(t);
    setKeys(k);
    setSyncStats(s);
    setSyncOpsCount(ops.length);
  }, [db, shop]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleGenerateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    const created = await createActivationKey(
      db,
      shop.id,
      { label: keyLabel, expiresAt: keyExpiry || null },
      session?.userId,
    );
    setIssuedOnce(created.plaintextKeyOnce);
    setKeyLabel('');
    setKeyExpiry('');
    await load();
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      await redeemActivationKey(db, shop.id, activateKey, activateName);
      setActivateKey('');
      setActivateName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Activation failed.');
    }
  };

  if (session && session.roleName.toLowerCase() !== 'admin') {
    return (
      <Card className="p-8 text-center space-y-2">
        <ShieldAlert className="h-8 w-8 text-[var(--danger)] mx-auto" />
        <h2 className="text-base font-semibold">Administrator Access Required</h2>
        <p className="text-xs text-[var(--text-secondary)]">
          Your current role ({session.roleName}) cannot manage terminal licensing or revocation.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Admin Control & Licensing</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Generate single-use SHA-256 activation keys, enforce terminal limits, revoke devices, and inspect sync outbox.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => { void load(); void refreshSyncCount(); }}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {/* Sync Outbox Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <Card className="p-3 text-center">
          <div className="text-[11px] text-[var(--text-secondary)]">Pending</div>
          <div className="text-lg font-semibold text-[var(--warning)]">{syncStats.pending}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] text-[var(--text-secondary)]">Acked</div>
          <div className="text-lg font-semibold text-[var(--accent)]">{syncStats.acked}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] text-[var(--text-secondary)]">Failed</div>
          <div className="text-lg font-semibold text-[var(--danger)]">{syncStats.failed}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] text-[var(--text-secondary)]">Conflicts</div>
          <div className="text-lg font-semibold">{syncStats.conflict}</div>
        </Card>
        <Card className="p-3 text-center">
          <div className="text-[11px] text-[var(--text-secondary)]">Total Ops</div>
          <div className="text-lg font-semibold">{syncOpsCount}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Generate Activation Key */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" />
            Generate Activation Key
          </h2>
          <form onSubmit={handleGenerateKey} className="space-y-3">
            <Input label="Label (e.g. Second Counter PC)" value={keyLabel} onChange={(e) => setKeyLabel(e.target.value)} />
            <Input label="Expiry Date (optional)" type="date" value={keyExpiry} onChange={(e) => setKeyExpiry(e.target.value)} />
            <Button type="submit" variant="primary" size="sm">Generate Single-Use Key</Button>
          </form>
          {issuedOnce && (
            <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-3 text-xs space-y-1">
              <div className="font-semibold">Copy this key now (only SHA-256 hash is stored):</div>
              <code className="block font-mono text-sm font-semibold">{issuedOnce}</code>
            </div>
          )}

          <div className="divide-y divide-[var(--border)] text-xs pt-2">
            {keys.map((k) => (
              <div key={k.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-mono font-medium">••••-{k.key_hint}</span>
                  {k.label && <span className="text-[var(--text-secondary)]"> · {k.label}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={k.status === 'unused' ? 'accent' : k.status === 'used' ? 'success' : 'danger'}>
                    {k.status}
                  </Badge>
                  {k.status === 'unused' && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-[var(--danger)]"
                      onClick={async () => {
                        if (!db || !shop) return;
                        await deleteUnusedActivationKey(db, shop.id, k.id, session?.userId);
                        await load();
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Active Terminals & Redeem */}
        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-[var(--accent)]" />
            Terminals ({terminals.filter((t) => t.status === 'active').length} / {shop?.max_terminals ?? 5} active)
          </h2>

          <div className="divide-y divide-[var(--border)] text-xs">
            {terminals.map((t) => (
              <div key={t.id} className="flex items-center justify-between py-2.5 gap-2">
                <div className="min-w-0">
                  <div className="font-medium truncate">{t.name} {t.is_host === 1 && <Badge variant="accent">Host</Badge>}</div>
                  <div className="font-mono text-[10px] text-[var(--text-secondary)] truncate">{t.id}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge variant={t.status === 'active' ? 'success' : 'danger'}>{t.status}</Badge>
                  {t.status === 'active' && t.is_host === 0 && (
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={async () => {
                        if (!db || !shop) return;
                        await revokeTerminal(db, shop.id, t.id, session?.userId);
                        await load();
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <form onSubmit={handleRedeem} className="space-y-2.5 border-t border-[var(--border)] pt-3">
            <h3 className="text-xs font-semibold">Activate Additional Terminal</h3>
            <Input label="Activation Key *" value={activateKey} onChange={(e) => setActivateKey(e.target.value.toUpperCase())} required />
            <Input label="Terminal Name *" value={activateName} onChange={(e) => setActivateName(e.target.value)} required />
            <Button type="submit" variant="secondary" size="sm">Redeem Key & Activate</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
