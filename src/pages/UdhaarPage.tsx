import * as React from 'react';
import { Plus, Banknote } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import {
  createCustomer,
  listCustomers,
  listUdhaarTransactions,
  recordUdhaarPayment,
} from '@/db/repositories/accountsRepo';
import { formatMoney, toMinorUnits } from '@/lib/money';

type CustomerRow = Awaited<ReturnType<typeof listCustomers>>[number];

export function UdhaarPage() {
  const { db, shop, session, refreshSyncCount } = useApp();
  const [customers, setCustomers] = React.useState<CustomerRow[]>([]);
  const [transactions, setTransactions] = React.useState<Awaited<ReturnType<typeof listUdhaarTransactions>>>([]);
  const [newCustomerOpen, setNewCustomerOpen] = React.useState(false);
  const [payTarget, setPayTarget] = React.useState<CustomerRow | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const [name, setName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [creditLimit, setCreditLimit] = React.useState('0.00');
  const [payAmount, setPayAmount] = React.useState('');
  const [payNote, setPayNote] = React.useState('');

  const currency = shop?.currency ?? 'PKR';

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [c, t] = await Promise.all([
      listCustomers(db, shop.id),
      listUdhaarTransactions(db, shop.id),
    ]);
    setCustomers(c);
    setTransactions(t);
  }, [db, shop]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      await createCustomer(
        db,
        shop.id,
        { name, phone, creditLimitMinor: toMinorUnits(creditLimit || '0') },
        session?.userId,
      );
      setName('');
      setPhone('');
      setCreditLimit('0.00');
      setNewCustomerOpen(false);
      await load();
      await refreshSyncCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add customer.');
    }
  };

  const handleReceivePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop || !payTarget) return;
    setError(null);
    try {
      await recordUdhaarPayment(db, {
        shopId: shop.id,
        customerId: payTarget.id,
        amountMinor: toMinorUnits(payAmount),
        paymentMethod: 'cash',
        note: payNote,
        userId: session?.userId,
      });
      setPayTarget(null);
      setPayAmount('');
      setPayNote('');
      await load();
      await refreshSyncCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Udhaar / Customer Credit</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Track customer credit accounts, payments received, and immutable ledger history.
          </p>
        </div>
        <Button variant="primary" size="sm" onClick={() => { setError(null); setNewCustomerOpen(true); }}>
          <Plus className="h-4 w-4" />
          Add Customer
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">
            Customers & Balances
          </div>
          {customers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No customers yet.</div>
          ) : (
            <div className="divide-y divide-[var(--border)] max-h-[420px] overflow-y-auto">
              {customers.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--text-primary)]">{c.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{c.phone ?? 'No phone'}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge variant={Number(c.udhaar_balance_minor) > 0 ? 'warning' : 'success'}>
                      {formatMoney(Number(c.udhaar_balance_minor), currency)}
                    </Badge>
                    {Number(c.udhaar_balance_minor) > 0 && (
                      <Button size="sm" variant="secondary" onClick={() => { setPayTarget(c); setError(null); }}>
                        <Banknote className="h-3.5 w-3.5" />
                        Receive
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">
            Udhaar Ledger History
          </div>
          {transactions.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No credit transactions recorded.</div>
          ) : (
            <div className="divide-y divide-[var(--border)] max-h-[420px] overflow-y-auto">
              {transactions.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <div>
                    <div className="font-medium">{t.customer_name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] capitalize">
                      {t.tx_type.replace('_', ' ')}{t.note ? ` · ${t.note}` : ''}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatMoney(Number(t.amount_minor), currency)}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">
                      Bal: {formatMoney(Number(t.balance_after_minor), currency)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Dialog open={newCustomerOpen} onClose={() => setNewCustomerOpen(false)} title="Add Customer">
        <form onSubmit={handleCreateCustomer} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <Input label="Customer Name *" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label={`Credit Limit (${currency})`} value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setNewCustomerOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Customer</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!payTarget} onClose={() => setPayTarget(null)} title={`Receive Payment — ${payTarget?.name ?? ''}`}>
        <form onSubmit={handleReceivePayment} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <div className="text-xs text-[var(--text-secondary)]">
            Outstanding: {formatMoney(Number(payTarget?.udhaar_balance_minor ?? 0), currency)}
          </div>
          <Input label={`Payment Amount (${currency}) *`} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required autoFocus />
          <Input label="Note" value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Payment</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
