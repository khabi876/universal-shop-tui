import * as React from 'react';
import { Save, DatabaseBackup, ShieldCheck, Wifi, Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { updateShopSettings, setModuleEnabled } from '@/db/repositories/shopRepo';
import { recordExpense, listExpenses } from '@/db/repositories/staffAndReportsRepo';
import { checkIntegrity } from '@/db/migrate';
import { restoreDbFromBytes } from '@/db/client';
import { APP_MODULES } from '@/config/modules';
import { formatMoney, toMinorUnits } from '@/lib/money';
import { LanSyncClient } from '@/sync/lanSyncClient';

export function SettingsPage() {
  const { db, shop, session, enabledModules, refreshShop, setSyncState } = useApp();
  const [name, setName] = React.useState(shop?.name ?? '');
  const [phone, setPhone] = React.useState(shop?.phone ?? '');
  const [address, setAddress] = React.useState(shop?.address ?? '');
  const [currency, setCurrency] = React.useState(shop?.currency ?? 'PKR');
  const [taxPercent, setTaxPercent] = React.useState(String((shop?.tax_bps ?? 0) / 100));
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [integrity, setIntegrity] = React.useState<{ ok: boolean; details: string } | null>(null);

  // Expenses quick entry
  const [expenses, setExpenses] = React.useState<Awaited<ReturnType<typeof listExpenses>>>([]);
  const [expCat, setExpCat] = React.useState('Utilities');
  const [expDesc, setExpDesc] = React.useState('');
  const [expAmount, setExpAmount] = React.useState('');

  // LAN Sync
  const [lanUrl, setLanUrl] = React.useState('ws://127.0.0.1:47890');
  const [lanToken, setLanToken] = React.useState('');
  const [lanMsg, setLanMsg] = React.useState<string | null>(null);
  const lanRef = React.useRef<LanSyncClient | null>(null);

  React.useEffect(() => {
    if (!db || !shop) return;
    void listExpenses(db, shop.id).then(setExpenses);
  }, [db, shop]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    const bps = Math.round((Number(taxPercent) || 0) * 100);
    await updateShopSettings(
      db,
      shop.id,
      { name, phone: phone || null, address: address || null, currency: currency.toUpperCase(), tax_bps: bps },
      session?.userId,
    );
    await refreshShop();
    setFeedback('Shop settings saved to SQLite.');
  };

  const handleCheckIntegrity = async () => {
    if (!db) return;
    const res = await checkIntegrity(db);
    setIntegrity(res);
  };

  const handleBackupDownload = async () => {
    if (!db?.exportBytes) {
      setFeedback('Native Tauri desktop backups are written directly to disk by SQLite.');
      return;
    }
    const bytes = await db.exportBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'application/x-sqlite3' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `universal-shop-backup-${new Date().toISOString().slice(0, 10)}.db`;
    a.click();
    URL.revokeObjectURL(url);
    setFeedback('SQLite backup downloaded.');
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!window.confirm('Restore database from this backup file? Current local data will be replaced.')) return;
    const buffer = await file.arrayBuffer();
    await restoreDbFromBytes(new Uint8Array(buffer));
    window.location.reload();
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    await recordExpense(db, {
      shopId: shop.id,
      category: expCat,
      description: expDesc,
      amountMinor: toMinorUnits(expAmount),
      expenseDate: new Date().toISOString().slice(0, 10),
      userId: session?.userId,
    });
    setExpDesc('');
    setExpAmount('');
    setExpenses(await listExpenses(db, shop.id));
    setFeedback('Expense recorded.');
  };

  const handleConnectLan = () => {
    if (!lanRef.current) {
      lanRef.current = new LanSyncClient((status) => {
        setSyncState(status.connected ? 'online' : status.lastError ? 'failed' : 'offline');
        setLanMsg(status.connected ? `Connected to ${status.endpoint}` : status.lastError ?? 'Disconnected');
      });
    }
    lanRef.current.connect(lanUrl, lanToken);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Settings & Backup</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Shop profile, tax rate, modules, expenses, SQLite integrity/backup, and LAN WebSocket sync.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 px-4 py-2 text-xs">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="p-5">
          <form onSubmit={handleSaveShop} className="space-y-3.5">
            <h2 className="text-sm font-semibold">Shop Profile & Tax</h2>
            <Input label="Shop Name" value={name} onChange={(e) => setName(e.target.value)} required />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} required />
              <Input label="Sales Tax (%)" type="number" step="0.01" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} />
            </div>
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Address" value={address} onChange={(e) => setAddress(e.target.value)} />
            <Button type="submit" variant="primary">
              <Save className="h-4 w-4" />
              Save Settings
            </Button>
          </form>
        </Card>

        <Card className="p-5 space-y-4">
          <h2 className="text-sm font-semibold">Database Backup & Integrity</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleCheckIntegrity}>
              <ShieldCheck className="h-4 w-4" />
              Run Integrity Check
            </Button>
            <Button variant="primary" onClick={handleBackupDownload}>
              <DatabaseBackup className="h-4 w-4" />
              Download Backup (.db)
            </Button>
          </div>
          {integrity && (
            <Badge variant={integrity.ok ? 'success' : 'danger'}>
              PRAGMA integrity_check: {integrity.details}
            </Badge>
          )}
          <div className="space-y-1.5 pt-2 border-t border-[var(--border)]">
            <label className="text-xs font-medium block">Restore From SQLite Backup</label>
            <input type="file" accept=".db,.sqlite,.sqlite3" onChange={handleRestoreUpload} className="text-xs" />
          </div>

          <div className="space-y-2.5 pt-3 border-t border-[var(--border)]">
            <h3 className="text-xs font-semibold flex items-center gap-1.5">
              <Wifi className="h-3.5 w-3.5 text-[var(--accent)]" />
              Same-Wi-Fi WebSocket Sync
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <Input label="LAN Host URL" value={lanUrl} onChange={(e) => setLanUrl(e.target.value)} />
              <Input label="Auth Token" type="password" value={lanToken} onChange={(e) => setLanToken(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleConnectLan}>Connect LAN</Button>
              {lanMsg && <span className="text-[11px] text-[var(--text-secondary)]">{lanMsg}</span>}
            </div>
          </div>
        </Card>
      </div>

      {/* Active Modules Toggle */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Enabled Shop Modules</h2>
        <div className="flex flex-wrap gap-2">
          {APP_MODULES.filter((m) => !m.adminOnly && m.id !== 'dashboard' && m.id !== 'settings' && m.id !== 'themes').map((mod) => {
            const on = enabledModules.includes(mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                onClick={async () => {
                  if (!db || !shop) return;
                  await setModuleEnabled(db, shop.id, mod.id, !on, session?.userId);
                  await refreshShop();
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium border cursor-pointer transition ${
                  on
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
                    : 'clay-raised text-[var(--text-secondary)]'
                }`}
              >
                {mod.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Expenses Tracker */}
      <Card className="p-5 space-y-3">
        <h2 className="text-sm font-semibold">Expenses (Included in Net Profit)</h2>
        <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
          <Input label="Category" value={expCat} onChange={(e) => setExpCat(e.target.value)} required />
          <Input label="Description" value={expDesc} onChange={(e) => setExpDesc(e.target.value)} required />
          <Input label={`Amount (${shop?.currency ?? 'PKR'})`} value={expAmount} onChange={(e) => setExpAmount(e.target.value)} required />
          <Button type="submit" variant="primary"><Plus className="h-4 w-4" />Add Expense</Button>
        </form>
        {expenses.length > 0 && (
          <div className="divide-y divide-[var(--border)] text-xs pt-2">
            {expenses.map((ex) => (
              <div key={ex.id} className="flex justify-between py-2">
                <span><strong>{ex.category}</strong> · {ex.description}</span>
                <span className="font-medium">{formatMoney(Number(ex.amount_minor), shop?.currency ?? 'PKR')}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
