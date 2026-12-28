import * as React from 'react';
import { ScanBarcode, Search } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useApp } from '@/context/AppContext';
import { findProductByCode, type ProductWithStock } from '@/db/repositories/catalogRepo';
import { formatMoney } from '@/lib/money';

export function ScannerPage() {
  const { db, shop } = useApp();
  const [code, setCode] = React.useState('');
  const [result, setResult] = React.useState<ProductWithStock | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const currency = shop?.currency ?? 'PKR';

  React.useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !shop || !code.trim()) return;
    setNotFound(false);
    const prod = await findProductByCode(db, shop.id, code.trim());
    setResult(prod);
    setNotFound(!prod);
    setCode('');
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">Scanner</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          USB keyboard-based barcode & QR scanners work automatically here—scan any item and press Enter.
        </p>
      </div>

      <Card className="p-6 max-w-xl space-y-4">
        <form onSubmit={handleLookup} className="flex gap-2">
          <div className="relative flex-1">
            <ScanBarcode className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[var(--accent)]" />
            <input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Scan barcode, QR payload, or type SKU..."
              className="clay-inset h-10 w-full rounded-xl pl-9 pr-3 text-sm"
            />
          </div>
          <Button type="submit" variant="primary">
            <Search className="h-4 w-4" />
            Lookup
          </Button>
        </form>

        {notFound && (
          <div className="rounded-xl border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-4 py-3 text-xs text-[var(--warning)]">
            No matching product found in SQLite. Check SKU or barcode in the Products module.
          </div>
        )}

        {result && (
          <Card elevation="raised" className="p-4 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-base font-semibold">{result.name}</div>
                <div className="text-xs font-mono text-[var(--text-secondary)]">
                  SKU: {result.sku} {result.barcode ? `· Barcode: ${result.barcode}` : ''}
                </div>
              </div>
              <Badge variant={Number(result.stock_qty) <= Number(result.min_stock_qty) ? 'warning' : 'success'}>
                {result.stock_qty} {result.unit} in stock
              </Badge>
            </div>
            <div className="text-lg font-semibold text-[var(--accent)]">
              {formatMoney(Number(result.selling_price_minor), currency)}
            </div>
          </Card>
        )}
      </Card>
    </div>
  );
}
