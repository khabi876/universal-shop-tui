import * as React from 'react';
import { KeyRound, ShieldCheck, Trash2, MonitorSmartphone, LogOut, RefreshCw, AlertCircle } from 'lucide-react';

interface KeyRow {
  id: string;
  shop_name: string;
  key_hint: string;
  max_terminals: number;
  status: string;
  expires_at: string | null;
  created_at: string;
}

interface TerminalRow {
  id: string;
  shop_name: string;
  terminal_name: string;
  key_hint: string;
  status: string;
  activated_at: string;
  last_verified_at: string;
}

export default function App() {
  const [token, setToken] = React.useState(() => sessionStorage.getItem('admin_session') || '');
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [signedIn, setSignedIn] = React.useState(Boolean(sessionStorage.getItem('admin_session')));

  const [keys, setKeys] = React.useState<KeyRow[]>([]);
  const [terminals, setTerminals] = React.useState<TerminalRow[]>([]);
  const [apiNotice, setApiNotice] = React.useState<string | null>(null);
  const [shopName, setShopName] = React.useState('');
  const [maxTerminals, setMaxTerminals] = React.useState('3');
  const [expiresDays, setExpiresDays] = React.useState('');
  const [issuedKey, setIssuedKey] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const authHeaders = React.useMemo(
    () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }),
    [token],
  );

  const loadOverview = React.useCallback(async (overrideToken?: string) => {
    const activeToken = overrideToken ?? token;
    if (!activeToken) return;
    setError(null);
    setApiNotice(null);
    try {
      const res = await fetch('/api/proxy?path=/v1/admin/overview', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      const data = await res.json();
      if (res.status === 401) {
        sessionStorage.removeItem('admin_session');
        setToken('');
        setSignedIn(false);
        setError('Session expired. Please sign in again.');
        return;
      }
      if (data.notConfigured) {
        setApiNotice(data.error);
        return;
      }
      if (!res.ok || !data.ok) {
        setError(data.error || 'Failed to load data.');
        return;
      }
      setKeys(data.keys || []);
      setTerminals(data.terminals || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Network error.');
    }
  }, [token]);

  React.useEffect(() => {
    if (signedIn && token) {
      void loadOverview();
    }
  }, [signedIn, token, loadOverview]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Invalid username or password.');
        return;
      }
      sessionStorage.setItem('admin_session', data.token);
      setToken(data.token);
      setPassword('');
      setSignedIn(true);
      await loadOverview(data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIssuedKey(null);
    try {
      const res = await fetch('/api/proxy?path=/v1/admin/keys', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          shop_name: shopName.trim(),
          max_terminals: Number(maxTerminals) || 3,
          expires_days: expiresDays ? Number(expiresDays) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || 'Could not create activation key.');
        return;
      }
      setIssuedKey(data.plaintext_key_once);
      setShopName('');
      await loadOverview();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create key.');
    }
  };

  const handleRevoke = async (id: string) => {
    await fetch(`/api/proxy?path=${encodeURIComponent(`/v1/admin/terminals/${id}/revoke`)}`, {
      method: 'POST',
      headers: authHeaders,
    });
    await loadOverview();
  };

  const handleDeleteKey = async (id: string) => {
    await fetch(`/api/proxy?path=${encodeURIComponent(`/v1/admin/keys/${id}`)}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    await loadOverview();
  };

  if (!signedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <form onSubmit={handleLogin} className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 shadow-md space-y-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-[var(--accent)]" />
            <div>
              <h1 className="text-lg font-semibold">Central Admin Panel</h1>
              <p className="text-xs text-[var(--muted)]">Universal Shop TUI — One master panel for all shops</p>
            </div>
          </div>
          {error && <div className="rounded-lg bg-red-100 px-3 py-2 text-xs text-red-700">{error}</div>}
          <div className="space-y-1">
            <label className="text-xs font-medium">Username</label>
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              required
              autoFocus
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
              required
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[var(--accent)] py-2.5 text-sm font-medium text-white cursor-pointer disabled:opacity-60"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl p-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Universal Shop TUI — Central Admin</h1>
          <p className="text-xs text-[var(--muted)]">Manage activation keys, expiry, device limits, and terminal revocations for all shops.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void loadOverview()} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs cursor-pointer">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button onClick={() => { sessionStorage.removeItem('admin_session'); setToken(''); setSignedIn(false); }} className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs cursor-pointer">
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </header>

      {apiNotice && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div>{apiNotice}</div>
        </div>
      )}

      {error && <div className="rounded-xl bg-red-100 px-4 py-2 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[var(--accent)]" /> Create Single-Use Activation Key
          </h2>
          <form onSubmit={handleCreateKey} className="space-y-3">
            <input placeholder="Shop Name" value={shopName} onChange={(e) => setShopName(e.target.value)} className="w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" required />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" min="1" placeholder="Max PCs" value={maxTerminals} onChange={(e) => setMaxTerminals(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
              <input type="number" min="1" placeholder="Expiry days (optional)" value={expiresDays} onChange={(e) => setExpiresDays(e.target.value)} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-medium text-white cursor-pointer">
              Generate Key
            </button>
          </form>
          {issuedKey && (
            <div className="rounded-xl border border-[var(--accent)] bg-emerald-50 p-3 text-xs">
              <div className="font-semibold">Copy this key now (only SHA-256 hash stored on server):</div>
              <code className="mt-1 block font-mono text-base font-bold">{issuedKey}</code>
            </div>
          )}
          <div className="divide-y divide-[var(--border)] text-xs">
            {keys.map((k) => (
              <div key={k.id} className="flex items-center justify-between py-2">
                <div>
                  <span className="font-mono font-semibold">••••-{k.key_hint}</span> · {k.shop_name}
                  <span className="text-[var(--muted)]"> ({k.status})</span>
                </div>
                {k.status === 'unused' && (
                  <button onClick={() => void handleDeleteKey(k.id)} className="text-red-600 cursor-pointer" title="Delete unused key">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <MonitorSmartphone className="h-4 w-4 text-[var(--accent)]" /> Registered Terminals ({terminals.length})
          </h2>
          <div className="divide-y divide-[var(--border)] text-xs">
            {terminals.length === 0 ? (
              <div className="py-6 text-center text-[var(--muted)]">No terminals activated yet.</div>
            ) : (
              terminals.map((t) => (
                <div key={t.id} className="flex items-center justify-between py-2.5 gap-2">
                  <div>
                    <div className="font-medium">{t.shop_name} — {t.terminal_name}</div>
                    <div className="font-mono text-[10px] text-[var(--muted)]">{t.id} · {t.status}</div>
                  </div>
                  {t.status === 'active' && (
                    <button onClick={() => void handleRevoke(t.id)} className="rounded-lg bg-[var(--danger)] px-2.5 py-1 text-[11px] font-medium text-white cursor-pointer">
                      Revoke
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
