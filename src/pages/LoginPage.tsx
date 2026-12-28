import * as React from 'react';
import { Store, LogIn } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { authenticateUser } from '@/db/repositories/shopRepo';

export function LoginPage() {
  const { db, shop, setSession } = useApp();
  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    setSubmitting(true);
    try {
      const session = await authenticateUser(db, shop.id, username, password);
      setSession(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] flex items-center justify-center p-4">
      <Card className="w-full max-w-md p-7 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="clay-raised flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--accent)]">
            <Store className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            {shop?.name ?? 'Universal Shop TUI'}
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Sign in with your local shop account to continue
          </p>
          <Badge variant="neutral">{shop?.currency ?? 'PKR'} · Offline-First</Badge>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]" role="alert">
              {error}
            </div>
          )}

          <Input
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="admin"
            autoComplete="username"
            required
            autoFocus
          />

          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter password"
            autoComplete="current-password"
            required
          />

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            <LogIn className="h-4 w-4" />
            {submitting ? 'Signing in...' : 'Sign In'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
