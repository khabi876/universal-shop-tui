import * as React from 'react';
import { ArrowUpDown, AlertTriangle } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import {
  adjustInventory,
  listInventoryMovements,
  listProducts,
  type ProductWithStock,
} from '@/db/repositories/catalogRepo';
import { formatMoney } from '@/lib/money';

export function InventoryPage() {
  const { db, shop, session, refreshSyncCount } = useApp();
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [movements, setMovements] = React.useState<Awaited<ReturnType<typeof listInventoryMovements>>>([]);
  const [lowOnly, setLowOnly] = React.useState(false);
  const [selected, setSelected] = React.useState<ProductWithStock | null>(null);
  const [delta, setDelta] = React.useState('1');
  const [type, setType] = React.useState<'adjustment' | 'transfer' | 'reconciliation'>('adjustment');
  const [note, setNote] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);

  const currency = shop?.currency ?? 'PKR';

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [p, m] = await Promise.all([
      listProducts(db, shop.id, { lowStockOnly: lowOnly }),
      listInventoryMovements(db, shop.id, 50),
    ]);
    setProducts(p);
    setMovements(m);
  }, [db, shop, lowOnly]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const handleAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop || !selected) return;
    setError(null);
    try {
      await adjustInventory(db, {
        shopId: shop.id,
        productId: selected.id,
        quantityDelta: Number(delta),
        movementType: type,
        note,
        userId: session?.userId,
        terminalId: session?.terminalId,
      });
      setSelected(null);
      setNote('');
      await load();
      await refreshSyncCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stock adjustment failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Stock / Inventory</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Every adjustment writes an immutable movement entry and sync outbox record.
          </p>
        </div>
        <label className="clay-raised inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs cursor-pointer">
          <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
          <AlertTriangle className="h-3.5 w-3.5 text-[var(--warning)]" />
          Low-stock only
        </label>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">
            Current Stock Levels
          </div>
          {products.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
              No products match the current filter.
            </div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Product</th>
                    <th className="px-4 py-2 font-medium text-right">Stock</th>
                    <th className="px-4 py-2 font-medium text-right">Value (Cost)</th>
                    <th className="px-4 py-2 font-medium text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {products.map((p) => {
                    const low = Number(p.stock_qty) <= Number(p.min_stock_qty);
                    return (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{p.name}</div>
                          <div className="font-mono text-[10px] text-[var(--text-secondary)]">{p.sku}</div>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge variant={low ? 'warning' : 'success'}>
                            {p.stock_qty} / min {p.min_stock_qty}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {formatMoney(Number(p.purchase_price_minor) * Number(p.stock_qty), currency)}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" variant="secondary" onClick={() => { setSelected(p); setDelta('1'); setError(null); }}>
                            <ArrowUpDown className="h-3 w-3" />
                            Adjust
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card className="overflow-hidden">
          <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">
            Stock Movement History
          </div>
          {movements.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)]">
              No stock movements recorded yet.
            </div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto divide-y divide-[var(--border)]">
              {movements.map((m) => (
                <div key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{m.product_name}</div>
                    <div className="text-[11px] text-[var(--text-secondary)] capitalize">
                      {m.movement_type}{m.note ? ` · ${m.note}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <Badge variant={m.quantity_delta >= 0 ? 'success' : 'warning'}>
                      {m.quantity_delta >= 0 ? `+${m.quantity_delta}` : m.quantity_delta} (→ {m.quantity_after})
                    </Badge>
                    <div className="text-[10px] text-[var(--text-secondary)] mt-0.5">
                      {new Date(m.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Dialog
        open={!!selected}
        onClose={() => setSelected(null)}
        title={`Adjust Stock — ${selected?.name ?? ''}`}
        description={`Current quantity: ${selected?.stock_qty ?? 0} ${selected?.unit ?? ''}. Use negative values to deduct stock.`}
      >
        <form onSubmit={handleAdjust} className="space-y-3.5">
          {error && (
            <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]">
              {error}
            </div>
          )}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium">Movement Type</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as typeof type)}
              className="clay-inset h-9 w-full rounded-xl px-3 text-sm"
            >
              <option value="adjustment">Adjustment</option>
              <option value="transfer">Transfer</option>
              <option value="reconciliation">Reconciliation</option>
            </select>
          </div>
          <Input label="Quantity Change (e.g. 10 or -3)" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} required />
          <Input label="Reason / Note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Damaged goods, count correction, etc." />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSelected(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Record Movement</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
