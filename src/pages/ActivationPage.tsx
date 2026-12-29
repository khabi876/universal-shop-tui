import * as React from 'react';
import { KeyRound, ShieldCheck, Loader2, Wifi } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { activateTerminalOnline, DEFAULT_LICENSE_API_URL } from '@/lib/licenseClient';

export function ActivationPage() {
  const { licenseBanner, saveLicenseEntitlement } = useApp();
  const [key, setKey] = React.useState('');
  const [terminalName, setTerminalName] = React.useState('Main Counter PC');
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!key.trim()) {
      setError('Please enter your admin-issued activation key.');
      return;
    }
    setSubmitting(true);
    try {
      const ent = await activateTerminalOnline(key, terminalName, DEFAULT_LICENSE_API_URL);
      await saveLicenseEntitlement(ent);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach central licensing server. First-time activation requires internet access.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-md p-7 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="clay-raised flex h-12 w-12 items-center justify-center rounded-2xl text-[var(--accent)]">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">
            Universal Shop TUI
          </h1>
          <p className="text-xs text-[var(--text-secondary)]">
            Enter your admin-issued activation key to unlock this Windows desktop terminal.
            Your local SQLite database stays strictly on this PC.
          </p>
          <Badge variant="accent">
            <Wifi className="h-3 w-3" />
            Online Verification Required
          </Badge>
        </div>

        {(error || licenseBanner) && (
          <div
            className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3.5 py-2.5 text-xs text-[var(--danger)]"
            role="alert"
          >
            {error ?? licenseBanner}
          </div>
        )}

        <form onSubmit={handleActivate} className="space-y-4">
          <Input
            label="Activation Key *"
            value={key}
            onChange={(e) => setKey(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            required
            autoFocus
          />

          <Input
            label="Terminal Name *"
            value={terminalName}
            onChange={(e) => setTerminalName(e.target.value)}
            placeholder="Main Counter PC"
            required
          />

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Verifying online...
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                Activate Terminal
              </>
            )}
          </Button>
        </form>

        <p className="text-center text-[11px] text-[var(--text-secondary)]">
          Need a key? Request one from the central administrator panel.
        </p>
      </Card>
    </div>
  );
}
