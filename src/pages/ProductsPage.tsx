import * as React from 'react';
import { Plus, Search, Archive, RotateCcw, Edit3, Download } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { useApp } from '@/context/AppContext';
import {
  archiveProduct,
  createCategory,
  createProduct,
  listCategories,
  listProducts,
  updateProduct,
  type ProductWithStock,
} from '@/db/repositories/catalogRepo';
import { formatMoney, fromMinorUnits, toMinorUnits } from '@/lib/money';
import { downloadCsv } from '@/lib/csv';

export function ProductsPage() {
  const { db, shop, session, refreshSyncCount } = useApp();
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [categories, setCategories] = React.useState<Array<{ id: string; name: string }>>([]);
  const [search, setSearch] = React.useState('');
  const [showArchived, setShowArchived] = React.useState(false);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<ProductWithStock | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  // Form state
  const [name, setName] = React.useState('');
  const [sku, setSku] = React.useState('');
  const [barcode, setBarcode] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [newCategoryName, setNewCategoryName] = React.useState('');
  const [unit, setUnit] = React.useState('pcs');
  const [purchasePrice, setPurchasePrice] = React.useState('0.00');
  const [sellingPrice, setSellingPrice] = React.useState('0.00');
  const [openingStock, setOpeningStock] = React.useState('0');
  const [minStock, setMinStock] = React.useState('5');

  const currency = shop?.currency ?? 'PKR';

  const load = React.useCallback(async () => {
    if (!db || !shop) return;
    const [p, c] = await Promise.all([
      listProducts(db, shop.id, { search, includeArchived: showArchived }),
      listCategories(db, shop.id),
    ]);
    setProducts(p);
    setCategories(c);
  }, [db, shop, search, showArchived]);

  React.useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSku('');
    setBarcode('');
    setCategoryId('');
    setUnit('pcs');
    setPurchasePrice('0.00');
    setSellingPrice('0.00');
    setOpeningStock('0');
    setMinStock('5');
    setError(null);
    setDialogOpen(true);
  };

  const openEdit = (p: ProductWithStock) => {
    setEditing(p);
    setName(p.name);
    setSku(p.sku);
    setBarcode(p.barcode ?? '');
    setCategoryId(p.category_id ?? '');
    setUnit(p.unit);
    setPurchasePrice(fromMinorUnits(Number(p.purchase_price_minor)));
    setSellingPrice(fromMinorUnits(Number(p.selling_price_minor)));
    setOpeningStock(String(p.stock_qty));
    setMinStock(String(p.min_stock_qty));
    setError(null);
    setDialogOpen(true);
  };

  const handleAddCategory = async () => {
    if (!db || !shop || !newCategoryName.trim()) return;
    try {
      const id = await createCategory(db, shop.id, newCategoryName.trim());
      setNewCategoryName('');
      await load();
      setCategoryId(id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create category.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop) return;
    setError(null);
    try {
      if (!name.trim()) throw new Error('Product name is required.');
      if (!sku.trim()) throw new Error('SKU is required.');
      const purchaseMinor = toMinorUnits(purchasePrice);
      const sellingMinor = toMinorUnits(sellingPrice);
      if (purchaseMinor < 0 || sellingMinor < 0) throw new Error('Prices cannot be negative.');

      if (editing) {
        await updateProduct(
          db,
          shop.id,
          editing.id,
          {
            name,
            sku,
            barcode: barcode.trim() || null,
            categoryId: categoryId || null,
            unit,
            purchasePriceMinor: purchaseMinor,
            sellingPriceMinor: sellingMinor,
            minStockQty: Number(minStock) || 0,
          },
          session?.userId,
        );
        setFeedback(`Updated "${name.trim()}".`);
      } else {
        await createProduct(db, {
          shopId: shop.id,
          name,
          sku,
          barcode: barcode.trim() || null,
          categoryId: categoryId || null,
          unit,
          purchasePriceMinor: purchaseMinor,
          sellingPriceMinor: sellingMinor,
          openingStockQty: Number(openingStock) || 0,
          minStockQty: Number(minStock) || 0,
          userId: session?.userId,
          terminalId: session?.terminalId,
        });
        setFeedback(`Added "${name.trim()}".`);
      }
      setDialogOpen(false);
      await load();
      await refreshSyncCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const handleArchiveToggle = async (p: ProductWithStock) => {
    if (!db || !shop) return;
    await archiveProduct(db, shop.id, p.id, p.is_archived === 0, session?.userId);
    setFeedback(p.is_archived === 0 ? `Archived "${p.name}".` : `Restored "${p.name}".`);
    await load();
    await refreshSyncCount();
  };

  const handleExportCsv = () => {
    downloadCsv(
      'products.csv',
      ['Name', 'SKU', 'Barcode', 'Category', 'Unit', 'Purchase Price', 'Selling Price', 'Stock', 'Min Stock'],
      products.map((p) => [
        p.name,
        p.sku,
        p.barcode ?? '',
        p.category_name ?? '',
        p.unit,
        fromMinorUnits(Number(p.purchase_price_minor)),
        fromMinorUnits(Number(p.selling_price_minor)),
        p.stock_qty,
        p.min_stock_qty,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Products</h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Manage catalog, categories, SKUs, barcodes, and exact minor-unit pricing.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={handleExportCsv} disabled={products.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="primary" size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Add Product
          </Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-[var(--accent)]/35 bg-[var(--accent)]/10 px-4 py-2 text-xs text-[var(--text-primary)]">
          {feedback}
        </div>
      )}

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--text-secondary)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by product name, SKU, or barcode..."
            className="clay-inset h-9 w-full rounded-xl pl-9 pr-3 text-sm text-[var(--text-primary)]"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
          />
          Show archived
        </label>
      </Card>

      <Card className="overflow-hidden">
        {products.length === 0 ? (
          <div className="px-5 py-12 text-center text-sm text-[var(--text-secondary)]">
            No products found. Click &ldquo;Add Product&rdquo; to create your first inventory item.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Product</th>
                  <th className="px-4 py-2.5 font-medium">SKU / Barcode</th>
                  <th className="px-4 py-2.5 font-medium">Category</th>
                  <th className="px-4 py-2.5 font-medium text-right">Cost</th>
                  <th className="px-4 py-2.5 font-medium text-right">Price</th>
                  <th className="px-4 py-2.5 font-medium text-right">Stock</th>
                  <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {products.map((p) => {
                  const low = Number(p.stock_qty) <= Number(p.min_stock_qty);
                  return (
                    <tr key={p.id} className="hover:bg-[var(--surface-raised)]/60">
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-[var(--text-primary)]">{p.name}</div>
                        {p.is_archived === 1 && <Badge variant="neutral">Archived</Badge>}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[var(--text-secondary)]">
                        <div>{p.sku}</div>
                        {p.barcode && <div className="text-[10px]">{p.barcode}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-[var(--text-secondary)]">
                        {p.category_name ?? '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {formatMoney(Number(p.purchase_price_minor), currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-medium">
                        {formatMoney(Number(p.selling_price_minor), currency)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <Badge variant={low ? 'warning' : 'success'}>
                          {p.stock_qty} {p.unit}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(p)} aria-label={`Edit ${p.name}`}>
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleArchiveToggle(p)} aria-label={p.is_archived ? `Restore ${p.name}` : `Archive ${p.name}`}>
                          {p.is_archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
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

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editing ? 'Edit Product' : 'Add Product'}
        description="Prices are saved as exact integer minor units."
      >
        <form onSubmit={handleSave} className="space-y-3.5">
          {error && (
            <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--danger)]/10 px-3 py-2 text-xs text-[var(--danger)]" role="alert">
              {error}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <Input label="Product Name *" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
            </div>
            <Input label="SKU *" value={sku} onChange={(e) => setSku(e.target.value.toUpperCase())} placeholder="ITEM-001" required />
            <Input label="Barcode (optional)" value={barcode} onChange={(e) => setBarcode(e.target.value)} placeholder="896..." />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-primary)]">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="clay-inset h-9 w-full rounded-xl px-3 text-sm text-[var(--text-primary)]"
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-primary)]">Quick Add Category</label>
              <div className="flex gap-1.5">
                <input
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="New category"
                  className="clay-inset h-9 flex-1 rounded-xl px-2.5 text-xs"
                />
                <Button type="button" size="sm" onClick={handleAddCategory}>Add</Button>
              </div>
            </div>
            <Input label={`Purchase Price (${currency})`} value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
            <Input label={`Selling Price (${currency}) *`} value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} required />
            {!editing && (
              <Input label="Opening Stock" type="number" value={openingStock} onChange={(e) => setOpeningStock(e.target.value)} />
            )}
            <Input label="Minimum Stock Alert" type="number" value={minStock} onChange={(e) => setMinStock(e.target.value)} />
            <Input label="Unit" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="pcs / kg / box" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editing ? 'Save Changes' : 'Create Product'}</Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
