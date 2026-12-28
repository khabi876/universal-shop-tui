import * as React from 'react';
import { ShoppingCart, Plus, Minus, Trash2, Printer, RotateCcw, Search } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import { listProducts, findProductByCode, type ProductWithStock } from '@/db/repositories/catalogRepo';
import { createSale, listSales, refundSale, type SaleRow } from '@/db/repositories/salesRepo';
import { listCustomers } from '@/db/repositories/accountsRepo';
import { addMinor, applyBasisPoints, formatMoney, fromMinorUnits, multiplyMinorByQty, subtractMinor, toMinorUnits } from '@/lib/money';

interface CartLine {
  product: ProductWithStock;
  quantity: number;
}

export function SalesPosPage() {
  const { db, shop, session, refreshSyncCount } = useApp();
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [customers, setCustomers] = React.useState<Array<{ id: string; name: string }>>([]);
  const [sales, setSales] = React.useState<SaleRow[]>([]);
  const [search, setSearch] = React.useState('');
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [customerId, setCustomerId] = React.useState('');
  const [discountInput, setDiscountInput] = React.useState('0.00');
  const [paymentMethod, setPaymentMethod] = React.useState<'cash' | 'card' | 'bank_transfer' | 'udhaar' | 'mixed'>('cash');
  const [paidInput, setPaidInput] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ receiptNumber: string; totalMinor: number; balanceMinor: number } | null>(null);

  const currency = shop?.currency ?? 'PKR';
  const taxBps = shop?.tax_bps ?? 0;

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [p, c, s] = await Promise.all([
      listProducts(db, shop.id),
      listCustomers(db, shop.id),
      listSales(db, shop.id, 30),
    ]);
    setProducts(p);
    setCustomers(c);
    setSales(s);
  }, [db, shop]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const addToCart = (product: ProductWithStock) => {
    setError(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > Number(product.stock_qty)) {
          setError(`Only ${product.stock_qty} in stock for "${product.name}".`);
          return prev;
        }
        return prev.map((l) => (l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l));
      }
      if (Number(product.stock_qty) <= 0) {
        setError(`"${product.name}" is out of stock.`);
        return prev;
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const handleBarcodeEnter = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || !db || !shop || !search.trim()) return;
    e.preventDefault();
    const match = await findProductByCode(db, shop.id, search.trim());
    if (match) {
      addToCart(match);
      setSearch('');
    }
  };

  const subtotalMinor = React.useMemo(
    () => cart.reduce((acc, l) => addMinor(acc, multiplyMinorByQty(Number(l.product.selling_price_minor), l.quantity)), 0),
    [cart],
  );
  const discountMinor = React.useMemo(() => {
    try {
      return Math.max(0, toMinorUnits(discountInput || '0'));
    } catch {
      return 0;
    }
  }, [discountInput]);
  const discountedSubtotal = Math.max(0, subtractMinor(subtotalMinor, discountMinor));
  const taxMinor = taxBps ? applyBasisPoints(discountedSubtotal, taxBps) : 0;
  const totalMinor = addMinor(discountedSubtotal, taxMinor);

  React.useEffect(() => {
    if (paymentMethod === 'udhaar') {
      setPaidInput('0.00');
    } else if (paidInput === '' || paymentMethod === 'cash' || paymentMethod === 'card' || paymentMethod === 'bank_transfer') {
      setPaidInput(fromMinorUnits(totalMinor));
    }
  }, [totalMinor, paymentMethod]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCheckout = async () => {
    if (!db || !shop) return;
    setError(null);
    try {
      const paidMinor = toMinorUnits(paidInput || '0');
      const result = await createSale(db, {
        shopId: shop.id,
        items: cart.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        customerId: customerId || null,
        discountMinor,
        taxBps,
        paidMinor,
        paymentMethod,
        userId: session?.userId,
        terminalId: session?.terminalId,
      });
      setReceipt(result);
      setCart([]);
      setDiscountInput('0.00');
      await load();
      await refreshSyncCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout failed.');
    }
  };

  const handleRefund = async (sale: SaleRow) => {
    if (!db || !shop) return;
    if (!window.confirm(`Refund sale ${sale.receipt_number}? Inventory will be restored.`)) return;
    await refundSale(db, shop.id, sale.id, session?.userId, session?.terminalId);
    await load();
    await refreshSyncCount();
  };

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode ?? '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Sales / POS</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Scan barcode or search products, build cart, complete atomic sales, and print receipts.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-4 py-2 text-xs text-[var(--danger)]" role="alert">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Product Picker */}
        <Card className="lg:col-span-7 p-4 space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleBarcodeEnter}
              placeholder="Scan barcode & press Enter, or search product..."
              className="clay-inset h-9 w-full rounded-xl pl-9 pr-3 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5 max-h-[420px] overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="sm:col-span-2 xl:col-span-3 py-10 text-center text-xs text-[var(--text-secondary)]">
                No products available. Add products first in the Products module.
              </div>
            ) : (
              filteredProducts.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="clay-raised rounded-xl p-3 text-left transition hover:bg-[var(--surface)] cursor-pointer space-y-1"
                >
                  <div className="truncate text-xs font-semibold text-[var(--text-primary)]">{p.name}</div>
                  <div className="text-[10px] font-mono text-[var(--text-secondary)]">{p.sku}</div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs font-semibold text-[var(--accent)]">
                      {formatMoney(Number(p.selling_price_minor), currency)}
                    </span>
                    <Badge variant={Number(p.stock_qty) <= Number(p.min_stock_qty) ? 'warning' : 'neutral'}>
                      {p.stock_qty}
                    </Badge>
                  </div>
                </button>
              ))
            )}
          </div>
        </Card>

        {/* Cart & Checkout */}
        <Card className="lg:col-span-5 p-4 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold inline-flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-[var(--accent)]" />
                Cart ({cart.reduce((a, b) => a + b.quantity, 0)} items)
              </h2>
              {cart.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setCart([])}>Clear</Button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="clay-inset rounded-xl p-6 text-center text-xs text-[var(--text-secondary)]">
                Cart is empty. Select a product or scan a barcode.
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)]">
                {cart.map((line) => (
                  <div key={line.product.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{line.product.name}</div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        {formatMoney(Number(line.product.selling_price_minor), currency)} each
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-6 w-6"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((l) => (l.product.id === line.product.id ? { ...l, quantity: l.quantity - 1 } : l))
                              .filter((l) => l.quantity > 0),
                          )
                        }
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-6 text-center font-medium">{line.quantity}</span>
                      <Button
                        size="icon"
                        variant="secondary"
                        className="h-6 w-6"
                        onClick={() => addToCart(line.product)}
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-[var(--danger)]"
                        onClick={() => setCart((prev) => prev.filter((l) => l.product.id !== line.product.id))}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-[var(--border)] pt-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-[11px] font-medium">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="clay-inset h-8 w-full rounded-lg px-2 text-xs"
                >
                  <option value="">Walk-in</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-medium">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as typeof paymentMethod)}
                  className="clay-inset h-8 w-full rounded-lg px-2 text-xs"
                >
                  <option value="cash">Cash</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="udhaar">Udhaar (Credit)</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>
              <Input label={`Discount (${currency})`} value={discountInput} onChange={(e) => setDiscountInput(e.target.value)} />
              <Input label={`Paid (${currency})`} value={paidInput} onChange={(e) => setPaidInput(e.target.value)} />
            </div>

            <div className="clay-inset rounded-xl p-3 space-y-1 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Subtotal</span>
                <span>{formatMoney(subtotalMinor, currency)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[var(--text-secondary)]">Discount</span>
                <span>-{formatMoney(discountMinor, currency)}</span>
              </div>
              {taxBps > 0 && (
                <div className="flex justify-between">
                  <span className="text-[var(--text-secondary)]">Tax ({(taxBps / 100).toFixed(2)}%)</span>
                  <span>{formatMoney(taxMinor, currency)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold pt-1 border-t border-[var(--border)]">
                <span>Total</span>
                <span className="text-[var(--accent)]">{formatMoney(totalMinor, currency)}</span>
              </div>
            </div>

            <Button variant="primary" className="w-full" onClick={handleCheckout} disabled={cart.length === 0}>
              Complete Sale
            </Button>
          </div>
        </Card>
      </div>

      {/* Sales History */}
      <Card className="overflow-hidden">
        <div className="border-b border-[var(--border)] px-4 py-3 text-sm font-semibold">Sales History</div>
        {sales.length === 0 ? (
          <div className="p-8 text-center text-xs text-[var(--text-secondary)]">No sales yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Receipt</th>
                  <th className="px-4 py-2 font-medium">Customer</th>
                  <th className="px-4 py-2 font-medium">Method</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium text-right">Total</th>
                  <th className="px-4 py-2 font-medium text-right">Balance</th>
                  <th className="px-4 py-2 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {sales.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2 font-mono">{s.receipt_number}</td>
                    <td className="px-4 py-2 text-[var(--text-secondary)]">{s.customer_name || 'Walk-in'}</td>
                    <td className="px-4 py-2 capitalize">{s.payment_method.replace('_', ' ')}</td>
                    <td className="px-4 py-2">
                      <Badge variant={s.status === 'refunded' ? 'danger' : 'success'}>{s.status}</Badge>
                    </td>
                    <td className="px-4 py-2 text-right font-medium">{formatMoney(Number(s.total_minor), currency)}</td>
                    <td className="px-4 py-2 text-right">{formatMoney(Number(s.balance_minor), currency)}</td>
                    <td className="px-4 py-2 text-right">
                      {s.status === 'completed' && (
                        <Button variant="ghost" size="sm" onClick={() => handleRefund(s)}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Dialog
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title={`Receipt ${receipt?.receiptNumber ?? ''}`}
        description="Sale saved atomically in SQLite."
      >
        <div className="space-y-3 text-sm">
          <div className="clay-inset rounded-xl p-4 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Shop</span>
              <span className="font-medium">{shop?.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Total</span>
              <span className="font-semibold">{formatMoney(receipt?.totalMinor ?? 0, currency)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Udhaar Balance</span>
              <span className="font-medium">{formatMoney(receipt?.balanceMinor ?? 0, currency)}</span>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="h-4 w-4" />
              Print Receipt
            </Button>
            <Button variant="primary" onClick={() => setReceipt(null)}>Done</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
