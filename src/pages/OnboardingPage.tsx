import * as React from 'react';
import { Store, CheckCircle2, ArrowRight, ArrowLeft, KeyRound, ShieldCheck, Layers } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { APP_MODULES } from '@/config/modules';
import { useApp } from '@/context/AppContext';
import { initializeNewShop } from '@/db/repositories/shopRepo';
import { cn } from '@/lib/utils';

const TOTAL_STEPS = 6;

const CATEGORIES = [
  { value: 'general_store', label: 'General Store' },
  { value: 'grocery', label: 'Grocery / Mart' },
  { value: 'clothing', label: 'Clothing & Apparel' },
  { value: 'electronics', label: 'Electronics & Mobile' },
  { value: 'wholesale', label: 'Wholesale / Distribution' },
  { value: 'pharmacy', label: 'Pharmacy / Retail' },
  { value: 'other', label: 'Other Independent Business' },
];

export function OnboardingPage() {
  const { db, setSession, refreshShop } = useApp();
  const [step, setStep] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  // Shop Info
  const [shopName, setShopName] = React.useState('');
  const [ownerName, setOwnerName] = React.useState('');
  const [businessCategory, setBusinessCategory] = React.useState('general_store');
  const [phone, setPhone] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [currency, setCurrency] = React.useState('PKR');
  const [timezone, setTimezone] = React.useState('Asia/Karachi');

  // Module Selection
  const [selectedModules, setSelectedModules] = React.useState<string[]>(() =>
    APP_MODULES.filter((m) => !m.adminOnly).map((m) => m.id),
  );

  // Admin Account
  const [adminFullName, setAdminFullName] = React.useState('');
  const [adminUsername, setAdminUsername] = React.useState('admin');
  const [adminEmail, setAdminEmail] = React.useState('');
  const [adminPassword, setAdminPassword] = React.useState('');
  const [adminConfirm, setAdminConfirm] = React.useState('');

  // Terminal
  const [terminalName, setTerminalName] = React.useState('Primary Counter PC');
  const [activationKey, setActivationKey] = React.useState('');

  // Result
  const [issuedKey, setIssuedKey] = React.useState<string | null>(null);

  const toggleModule = (id: string) => {
    if (id === 'dashboard' || id === 'settings' || id === 'themes') return;
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id],
    );
  };

  const nextStep = () => {
    setError(null);
    if (step === 2) {
      if (!shopName.trim()) return setError('Shop name is required.');
      if (!ownerName.trim()) return setError('Owner name is required.');
      if (!adminFullName.trim()) setAdminFullName(ownerName.trim());
    }
    if (step === 4) {
      if (!adminFullName.trim()) return setError('Administrator full name is required.');
      if (!adminUsername.trim() || adminUsername.trim().length < 3) {
        return setError('Username must be at least 3 characters.');
      }
      if (adminPassword.length < 6) {
        return setError('Password must be at least 6 characters.');
      }
      if (adminPassword !== adminConfirm) {
        return setError('Passwords do not match.');
      }
    }
    if (step === 5 && !terminalName.trim()) {
      return setError('Terminal name is required.');
    }
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const handleInitialize = async () => {
    if (!db) return setError('SQLite database is not ready yet.');
    setError(null);
    setSubmitting(true);
    try {
      const result = await initializeNewShop(db, {
        shopName,
        ownerName,
        businessCategory,
        phone,
        address,
        currency,
        timezone,
        enabledModuleIds: selectedModules,
        adminUsername,
        adminFullName,
        adminPassword,
        adminEmail,
        terminalName,
        activationKey: activationKey.trim() || undefined,
      });
      setIssuedKey(result.generatedFirstKey);
      setSession(result.session);
      await refreshShop();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize shop.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-2xl p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div className="flex items-center gap-3">
            <div className="clay-raised flex h-11 w-11 items-center justify-center rounded-2xl text-[var(--accent)]">
              <Store className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-[var(--text-primary)]">
                Universal Shop TUI
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                First-launch setup wizard · Step {step} of {TOTAL_STEPS}
              </p>
            </div>
          </div>
          <Badge variant="accent">SQLite Local-First</Badge>
        </div>

        {/* Progress Bar */}
        <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
          {Array.from({ length: TOTAL_STEPS }, (_, idx) => (
            <div
              key={idx}
              className={cn(
                'h-1.5 rounded-full transition-colors',
                idx + 1 <= step ? 'bg-[var(--accent)]' : 'bg-[var(--border)]',
              )}
            />
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-2.5 text-xs text-[var(--danger)]" role="alert">
            {error}
          </div>
        )}

        {/* Step 1: Welcome */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Welcome to Universal Shop TUI</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Set up your offline-first desktop shop management system. All sales, products, stock movements, and credit ledgers are stored securely inside a local SQLite database with exact integer minor-unit math.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <Card elevation="raised" className="p-4 space-y-1">
                <Layers className="h-4 w-4 text-[var(--accent)]" />
                <div className="text-xs font-semibold">12 Modular Tools</div>
                <div className="text-[11px] text-[var(--text-secondary)]">Enable only what your business needs.</div>
              </Card>
              <Card elevation="raised" className="p-4 space-y-1">
                <ShieldCheck className="h-4 w-4 text-[var(--accent)]" />
                <div className="text-xs font-semibold">PBKDF2 Security</div>
                <div className="text-[11px] text-[var(--text-secondary)]">Passwords and keys are hashed, never plaintext.</div>
              </Card>
              <Card elevation="raised" className="p-4 space-y-1">
                <KeyRound className="h-4 w-4 text-[var(--accent)]" />
                <div className="text-xs font-semibold">Multi-Terminal Ready</div>
                <div className="text-[11px] text-[var(--text-secondary)]">Add more Windows PCs with activation keys.</div>
              </Card>
            </div>
          </div>
        )}

        {/* Step 2: Shop Info */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Shop Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Shop Name *"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="e.g. Al-Madina General Store"
                autoFocus
              />
              <Input
                label="Owner Name *"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="e.g. Muhammad Ali"
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-primary)]">
                  Business Category
                </label>
                <select
                  value={businessCategory}
                  onChange={(e) => setBusinessCategory(e.target.value)}
                  className="clay-inset h-9 w-full rounded-xl px-3 text-sm text-[var(--text-primary)]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <Input
                label="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+92 300 0000000"
              />
              <Input
                label="Currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                placeholder="PKR"
              />
              <Input
                label="Time Zone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                placeholder="Asia/Karachi"
              />
              <div className="sm:col-span-2">
                <Input
                  label="Shop Address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, Market, City"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Module Selection */}
        {step === 3 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Select Active Modules</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Dashboard, Settings, and Themes are always enabled. You can toggle other modules anytime later.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {APP_MODULES.filter((m) => !m.adminOnly).map((mod) => {
                const locked = mod.id === 'dashboard' || mod.id === 'settings' || mod.id === 'themes';
                const checked = selectedModules.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => toggleModule(mod.id)}
                    className={cn(
                      'clay-raised rounded-xl p-3 text-left transition cursor-pointer flex items-start gap-2.5',
                      checked && 'ring-1 ring-[var(--accent)]',
                      locked && 'opacity-80 cursor-default',
                    )}
                  >
                    <CheckCircle2
                      className={cn(
                        'h-4 w-4 mt-0.5 shrink-0',
                        checked ? 'text-[var(--accent)]' : 'text-[var(--border)]',
                      )}
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">{mod.label}</div>
                      <div className="text-[11px] text-[var(--text-secondary)] line-clamp-2">
                        {mod.shortDescription}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step 4: Admin Account */}
        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Administrator Account</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Create the primary shop administrator account used to manage staff, settings, and terminals.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <Input
                label="Full Name *"
                value={adminFullName}
                onChange={(e) => setAdminFullName(e.target.value)}
                placeholder="Shop Owner"
              />
              <Input
                label="Username *"
                value={adminUsername}
                onChange={(e) => setAdminUsername(e.target.value)}
                placeholder="admin"
              />
              <div className="sm:col-span-2">
                <Input
                  label="Email (optional, for cloud sync recovery)"
                  type="email"
                  value={adminEmail}
                  onChange={(e) => setAdminEmail(e.target.value)}
                  placeholder="owner@example.com"
                />
              </div>
              <Input
                label="Password *"
                type="password"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
                placeholder="Minimum 6 characters"
              />
              <Input
                label="Confirm Password *"
                type="password"
                value={adminConfirm}
                onChange={(e) => setAdminConfirm(e.target.value)}
                placeholder="Re-enter password"
              />
            </div>
          </div>
        )}

        {/* Step 5: Terminal Activation */}
        {step === 5 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold">Primary Terminal Activation</h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Name this Windows PC. Leave the activation key blank to automatically generate a cryptographically secure single-use key for this primary terminal.
              </p>
            </div>
            <Input
              label="Terminal Name *"
              value={terminalName}
              onChange={(e) => setTerminalName(e.target.value)}
              placeholder="Primary Counter PC"
            />
            <Input
              label="Activation Key (optional for first PC)"
              value={activationKey}
              onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
              placeholder="XXXX-XXXX-XXXX-XXXX"
              hint="Stored only as a SHA-256 hash inside SQLite."
            />
          </div>
        )}

        {/* Step 6: Review & Initialize */}
        {step === 6 && (
          <div className="space-y-4">
            <h2 className="text-base font-semibold">Review & Initialize Database</h2>
            <Card elevation="inset" className="p-4 space-y-2 text-xs">
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Shop</span>
                <span className="font-medium text-[var(--text-primary)]">{shopName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Owner / Admin</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {adminFullName} (@{adminUsername.toLowerCase()})
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Currency / Time Zone</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {currency} · {timezone}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Active Modules</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {selectedModules.length} enabled
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Primary Terminal</span>
                <span className="font-medium text-[var(--text-primary)]">{terminalName}</span>
              </div>
            </Card>
            {issuedKey && (
              <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent)]/10 p-3 text-xs">
                Primary terminal activated with key: <code className="font-mono font-semibold">{issuedKey}</code>
              </div>
            )}
          </div>
        )}

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <Button
            variant="secondary"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1 || submitting}
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </Button>

          {step < TOTAL_STEPS ? (
            <Button variant="primary" onClick={nextStep}>
              {step === 1 ? 'Create New Shop' : 'Continue'}
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button variant="primary" onClick={handleInitialize} disabled={submitting}>
              {submitting ? 'Initializing SQLite...' : 'Initialize Shop & Launch'}
              <CheckCircle2 className="h-4 w-4" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
