import * as React from 'react';
import { Plus, ShoppingBag, Banknote } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import {
  createPurchase,
  createSupplier,
  listPurchases,
  listSuppliers,
  paySupplierBalance,
} from '@/db/repositories/accountsRepo';
import { listProducts, type ProductWithStock } from '@/db/repositories/catalogRepo';
import { formatMoney, toMinorUnits } from '@/lib/money';

type SupplierRow = Awaited<ReturnType<typeof listSuppliers>>[number];

export function SuppliersPage() {
  const { db, shop, session } = useApp();
  const [suppliers, setSuppliers] = React.useState<SupplierRow[]>([]);
  const [purchases, setPurchases] = React.useState<Awaited<ReturnType<typeof listPurchases>>>([]);
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [newSupplierOpen, setNewSupplierOpen] = React.useState(false);
  const [newPurchaseOpen, setNewPurchaseOpen] = React.useState(false);
  const [payTarget, setPayTarget] = React.useState<SupplierRow | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  // Forms
  const [sName, setSName] = React.useState('');
  const [sContact, setSContact] = React.useState('');
  const [sPhone, setSPhone] = React.useState('');

  const [poSupplierId, setPoSupplierId] = React.useState('');
  const [poProductId, setPoProductId] = React.useState('');
  const [poQty, setPoQty] = React.useState('1');
  const [poCost, setPoCost] = React.useState('0.00');
  const [poPaid, setPoPaid] = React.useState('0.00');

  const [payAmount, setPayAmount] = React.useState('');

  const currency = shop?.currency ?? 'PKR';

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [s, p, prod] = await Promise.all([
      listSuppliers(db, shop.id),
      listPurchases(db, shop.id),
      listProducts(db, shop.id),
    ]);
    setSuppliers(s);
    setPurchases(p);
    setProducts(prod);
  }, [db, shop]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      await createSupplier(db, shop.id, { name: sName, contactPerson: sContact, phone: sPhone }, session?.userId);
      setSName('');
      setSContact('');
      setSPhone('');
      setNewSupplierOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create supplier.');
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      await createPurchase(db, {
        shopId: shop.id,
        supplierId: poSupplierId,
        productId: poProductId,
        quantity: Number(poQty),
        unitCostMinor: toMinorUnits(poCost),
        paidMinor: toMinorUnits(poPaid || '0'),
        userId: session?.userId,
      });
      setNewPurchaseOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record purchase.');
    }
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop || !payTarget) return;
    setError(null);
    try {
      await paySupplierBalance(db, {
        shopId: shop.id,
        supplierId: payTarget.id,
        amountMinor: toMinorUnits(payAmount),
        userId: session?.userId,
      });
      setPayTarget(null);
      setPayAmount('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to pay supplier.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Suppliers & Purchases</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Manage supplier profiles, record stock purchases, and settle outstanding balances.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => { setError(null); setNewPurchaseOpen(true); }} disabled={suppliers.length === 0 || products.length === 0}>
            <ShoppingBag className="h-3.5 w-3.5" />
            Record Purchase
          </Button>
          <Button variant="primary" size="sm" onClick={() => { setError(null); setNewSupplierOpen(true); }}>
            <Plus className="h-4 w-4" />
            Add Supplier
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">Suppliers</div>
          {suppliers.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No suppliers yet.</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {suppliers.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                  <div>
                    <div className="font-medium">{s.name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)]">{s.contact_person ?? s.phone ?? '—'}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={Number(s.outstanding_minor) > 0 ? 'warning' : 'success'}>
                      {formatMoney(Number(s.outstanding_minor), currency)}
                    </Badge>
                    {Number(s.outstanding_minor) > 0 && (
                      <Button size="sm" variant="secondary" onClick={() => { setPayTarget(s); setError(null); }}>
                        <Banknote className="h-3.5 w-3.5" />
                        Pay
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">Purchase History</div>
          {purchases.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No purchases recorded.</div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {purchases.map((po) => (
                <div key={po.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <div>
                    <div className="font-mono font-medium">{po.reference_number} · {po.supplier_name}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">{new Date(po.created_at).toLocaleString()}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{formatMoney(Number(po.total_minor), currency)}</div>
                    <div className="text-[10px] text-[var(--text-secondary)]">Bal: {formatMoney(Number(po.balance_minor), currency)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Dialog open={newSupplierOpen} onClose={() => setNewSupplierOpen(false)} title="Add Supplier">
        <form onSubmit={handleAddSupplier} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <Input label="Supplier Name *" value={sName} onChange={(e) => setSName(e.target.value)} required autoFocus />
          <Input label="Contact Person" value={sContact} onChange={(e) => setSContact(e.target.value)} />
          <Input label="Phone" value={sPhone} onChange={(e) => setSPhone(e.target.value)} />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setNewSupplierOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Supplier</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={newPurchaseOpen} onClose={() => setNewPurchaseOpen(false)} title="Record Stock Purchase">
        <form onSubmit={handleCreatePurchase} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <div className="space-y-1">
            <label className="text-xs font-medium">Supplier *</label>
            <select required value={poSupplierId} onChange={(e) => setPoSupplierId(e.target.value)} className="clay-inset h-9 w-full rounded-xl px-3 text-sm">
              <option value="">Select supplier...</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Product *</label>
            <select required value={poProductId} onChange={(e) => setPoProductId(e.target.value)} className="clay-inset h-9 w-full rounded-xl px-3 text-sm">
              <option value="">Select product...</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Qty *" type="number" value={poQty} onChange={(e) => setPoQty(e.target.value)} required />
            <Input label={`Unit Cost (${currency})`} value={poCost} onChange={(e) => setPoCost(e.target.value)} required />
            <Input label={`Paid (${currency})`} value={poPaid} onChange={(e) => setPoPaid(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setNewPurchaseOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save & Add Stock</Button>
          </div>
        </form>
      </Dialog>

      <Dialog open={!!payTarget} onClose={() => setPayTarget(null)} title={`Pay Supplier — ${payTarget?.name ?? ''}`}>
        <form onSubmit={handlePaySupplier} className="space-y-3">
          {error && <div className="text-xs text-[var(--danger)]">{error}</div>}
          <Input label={`Payment Amount (${currency}) *`} value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required autoFocus />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Payment</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
